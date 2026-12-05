import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  Observable,
  Subject,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  startWith,
  takeUntil,
} from 'rxjs';
import { linkPrivadoConfirmado } from '../link-privado';
import { EditorTipoOpcoes } from './editor-tipo-opcoes';
import {
  DefinicaoTipoOpcoes,
  TipoOpcoesDetalhe,
  TiposOpcoesService,
  classificacoesDeOpcoes,
  modosDeOpcoes,
} from './tipos-opcoes.service';

type Estado =
  | { status: 'novo' | 'carregando' | 'falha' | 'indisponivel' }
  | { status: 'detalhe'; tipo: TipoOpcoesDetalhe; podeEditar: boolean }
  | { status: 'cadastrado'; link: string };

const mensagensPendencias = new Map([
  ['nome', 'Revise o nome do Tipo de Opções.'],
  ['disponibilizacao', 'Revise a disponibilização das opções.'],
  ['opcoes', 'Revise a lista de opções.'],
  ['rotulo', 'Revise o rótulo desta opção.'],
  ['classificacao', 'Revise a classificação desta opção. Use cada declaração no máximo uma vez.'],
  ['id', 'Não foi possível manter esta opção na nova versão. Confira a definição vigente.'],
]);
const naoConfirmado = 'Não foi possível confirmar a gravação. O preenchimento foi mantido.';

function pendenciasDe(corpo: unknown, totalOpcoes: number): ReadonlyMap<string, string> {
  const mensagens = new Map<string, string>();
  if (
    !corpo ||
    typeof corpo !== 'object' ||
    !('pendencias' in corpo) ||
    !Array.isArray(corpo.pendencias)
  ) {
    return mensagens;
  }
  const caminhos: unknown[] = corpo.pendencias;
  for (const caminho of caminhos) {
    if (typeof caminho !== 'string') continue;
    if (['nome', 'disponibilizacao', 'opcoes'].includes(caminho)) {
      mensagens.set(caminho, mensagensPendencias.get(caminho) ?? 'Revise o preenchimento.');
      continue;
    }
    const opcao = /^opcoes\[(\d+)\](?:\.(rotulo|classificacao|id))?$/.exec(caminho);
    if (!opcao || Number(opcao[1]) >= totalOpcoes) continue;
    mensagens.set(caminho, mensagensPendencias.get(opcao[2]) ?? 'Revise esta opção.');
  }
  return mensagens;
}

@Component({
  selector: 'app-tipo-opcoes-page',
  imports: [RouterLink, EditorTipoOpcoes],
  templateUrl: './tipo-opcoes-page.html',
})
export class TipoOpcoesPage implements OnInit {
  private readonly api = inject(TiposOpcoesService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly confirmacao = viewChild<ElementRef<HTMLElement>>('confirmacao');
  private readonly mudouRota = new Subject<void>();
  private acesso: { id: string | null; credencial: string } = { id: null, credencial: '' };

  protected readonly estado = signal<Estado>({ status: 'carregando' });
  protected readonly salvando = signal(false);
  readonly cadastroPendente = computed(() => this.estado().status === 'novo' && this.salvando());
  protected readonly aviso = signal('');
  protected readonly erro = signal('');
  protected readonly pendencias = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly modos = modosDeOpcoes;
  protected readonly classificacoes = classificacoesDeOpcoes;

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        startWith(null),
        map(() => {
          const id = this.rota.snapshot.paramMap.get('tipoOpcoesId');
          return { id, credencial: id ? (this.rota.snapshot.fragment?.trim() ?? '') : '' };
        }),
        distinctUntilChanged((a, b) => a.id === b.id && a.credencial === b.credencial),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acesso) => {
        this.mudouRota.next();
        this.acesso = acesso;
        this.limparRetorno();
        this.consultar();
      });
  }

  protected consultar(): void {
    const { id, credencial } = this.acesso;
    if (!id) {
      this.estado.set({ status: 'novo' });
      return;
    }
    this.estado.set({ status: 'carregando' });
    this.api
      .consultar(id)
      .pipe(takeUntil(this.mudouRota), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tipo) => this.estado.set({ status: 'detalhe', tipo, podeEditar: !!credencial }),
        error: (erro: unknown) => {
          this.estado.set({
            status:
              erro instanceof HttpErrorResponse && [400, 404].includes(erro.status)
                ? 'indisponivel'
                : 'falha',
          });
        },
      });
  }

  protected salvar(definicao: DefinicaoTipoOpcoes): void {
    if (this.salvando()) return;
    const estado = this.estado();
    const { id, credencial } = this.acesso;
    if (estado.status === 'novo') {
      this.gravar(this.api.cadastrar(definicao), definicao, (resposta) => {
        const link = linkPrivadoConfirmado(resposta);
        if (!link) {
          this.erro.set(naoConfirmado);
          return;
        }
        this.estado.set({ status: 'cadastrado', link });
        afterNextRender(() => this.confirmacao()?.nativeElement.focus(), {
          injector: this.injector,
        });
      });
    } else if (estado.status === 'detalhe' && id && credencial && estado.podeEditar) {
      this.gravar(this.api.alterar(id, credencial, definicao), definicao, ({ status, body }) => {
        if (
          status !== 200 ||
          body?.tipoOpcoesId !== id ||
          !body.versaoId ||
          !Array.isArray(body.opcoes)
        ) {
          this.erro.set(naoConfirmado);
          return;
        }
        this.estado.set({ status: 'detalhe', tipo: body, podeEditar: true });
        this.aviso.set('Nova versão salva. Vinculações existentes não foram alteradas.');
      });
    }
  }

  protected limparPendenciasDeOpcoes(): void {
    this.pendencias.update(
      (atual) => new Map([...atual].filter(([caminho]) => !caminho.startsWith('opcoes'))),
    );
  }

  protected async copiarLink(campo: HTMLInputElement): Promise<void> {
    const estado = this.estado();
    if (estado.status !== 'cadastrado') return;
    try {
      await navigator.clipboard.writeText(estado.link);
      if (this.estado() === estado) this.aviso.set('Link copiado.');
    } catch {
      if (this.estado() !== estado) return;
      campo.focus();
      campo.select();
      this.aviso.set('Não foi possível copiar automaticamente. Copie o link selecionado.');
    }
  }

  private limparRetorno(): void {
    this.pendencias.set(new Map());
    this.aviso.set('');
    this.erro.set('');
  }

  private gravar<T>(
    requisicao: Observable<T>,
    definicao: DefinicaoTipoOpcoes,
    tratarResposta: (resposta: T) => void,
  ): void {
    this.limparRetorno();
    this.salvando.set(true);
    requisicao
      .pipe(
        takeUntil(this.mudouRota),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.salvando.set(false)),
      )
      .subscribe({
        next: tratarResposta,
        error: (erro: unknown) => {
          if (erro instanceof HttpErrorResponse && erro.status === 400) {
            this.pendencias.set(pendenciasDe(erro.error, definicao.opcoes.length));
            this.erro.set('A API rejeitou a definição enviada. Revise o preenchimento.');
          } else if (erro instanceof HttpErrorResponse && erro.status === 404 && this.acesso.id) {
            this.erro.set(
              'Não foi possível salvar a alteração. O Tipo de Opções não está disponível para edição.',
            );
          } else {
            this.erro.set(naoConfirmado);
          }
        },
      });
  }
}
