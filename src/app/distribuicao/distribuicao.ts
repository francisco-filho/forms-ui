import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
  ElementRef,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Observable, Subject, distinctUntilChanged, filter, map, startWith, takeUntil } from 'rxjs';
import { AcessoDistribuicao, Distribuicao, DistribuicaoService } from './distribuicao.service';
import { lerPendencias } from './pendencias-distribuicao';

interface EmailEmEdicao {
  id: number;
  email: string;
}

type EstadoPagina = 'carregando' | 'indisponivel' | 'erro' | 'pronta';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

@Component({
  selector: 'app-distribuicao',
  templateUrl: './distribuicao.html',
  styleUrl: './distribuicao.css',
})
export class DistribuicaoPage implements OnInit {
  private readonly api = inject(DistribuicaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly mudouAcesso = new Subject<void>();
  private readonly camposEmail = viewChildren<ElementRef<HTMLInputElement>>('campoEmail');
  private readonly botaoAdicionar = viewChild<ElementRef<HTMLButtonElement>>('botaoAdicionar');
  private acesso: AcessoDistribuicao | null = null;
  private proximoId = 0;

  protected readonly estado = signal<EstadoPagina>('carregando');
  protected readonly distribuicao = signal<Distribuicao | null>(null);
  protected readonly rascunho = signal<readonly EmailEmEdicao[]>([]);
  protected readonly salvando = signal(false);
  protected readonly aviso = signal('');
  protected readonly erro = signal('');
  protected readonly errosCampos = signal<ReadonlyMap<number, string>>(new Map());
  protected readonly emPreparacao = computed(
    () => this.distribuicao()?.situacao === 'EM_PREPARACAO',
  );
  protected readonly alterada = computed(() => {
    const salvos = this.distribuicao()?.destinatarios ?? [];
    const atuais = this.rascunho();
    return (
      atuais.length !== salvos.length ||
      atuais.some(({ email }, indice) => email !== salvos[indice].email)
    );
  });

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        startWith(null),
        map(() => ({
          coletaId: this.rota.snapshot.paramMap.get('coletaId') ?? '',
          credencial: this.rota.snapshot.fragment ?? '',
        })),
        distinctUntilChanged((a, b) => a.coletaId === b.coletaId && a.credencial === b.credencial),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acesso) => {
        this.mudouAcesso.next();
        this.acesso = uuid.test(acesso.coletaId) && acesso.credencial.trim() ? acesso : null;
        this.distribuicao.set(null);
        this.rascunho.set([]);
        this.salvando.set(false);
        this.consultar();
      });
  }

  protected consultar(): void {
    this.limparRetorno();
    if (!this.acesso) {
      this.estado.set('indisponivel');
      return;
    }
    this.estado.set('carregando');
    this.noAcessoAtual(this.api.consultar(this.acesso)).subscribe({
      next: (distribuicao) => {
        this.distribuicao.set(distribuicao);
        this.rascunho.set(distribuicao.destinatarios.map(({ email }) => this.novoItem(email)));
        this.estado.set('pronta');
      },
      error: (erro: unknown) => {
        this.distribuicao.set(null);
        this.rascunho.set([]);
        this.estado.set(
          erro instanceof HttpErrorResponse && [400, 404].includes(erro.status)
            ? 'indisponivel'
            : 'erro',
        );
      },
    });
  }

  protected adicionar(): void {
    if (!this.podeEditar()) return;
    this.limparRetorno();
    const indice = this.rascunho().length;
    this.rascunho.update((itens) => [...itens, this.novoItem('')]);
    this.focarEditor(indice);
  }

  protected alterar(indice: number, email: string): void {
    if (!this.podeEditar()) return;
    this.aviso.set('');
    this.erro.set('');
    this.errosCampos.update((erros) => {
      const restantes = new Map(erros);
      restantes.delete(indice);
      return restantes;
    });
    this.rascunho.update((itens) =>
      itens.map((item, posicao) => (posicao === indice ? { ...item, email } : item)),
    );
  }

  protected remover(indice: number): void {
    if (!this.podeEditar()) return;
    this.limparRetorno();
    this.rascunho.update((itens) => itens.filter((_, posicao) => posicao !== indice));
    this.focarEditor(indice);
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    const acesso = this.acesso;
    if (!acesso || !this.podeEditar() || !this.alterada()) return;
    const emails = this.rascunho().map(({ email }) => email);
    this.limparRetorno();
    this.salvando.set(true);
    this.noAcessoAtual(this.api.salvar(acesso, emails)).subscribe({
      next: () => {
        this.salvando.set(false);
        this.distribuicao.set({
          situacao: 'EM_PREPARACAO',
          destinatarios: emails.map((email) => ({ email, situacaoEnvio: 'PENDENTE' })),
        });
        this.aviso.set('Lista salva. Nenhum convite foi enviado.');
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        if (erro instanceof HttpErrorResponse && erro.status === 404) {
          this.distribuicao.set(null);
          this.rascunho.set([]);
          this.estado.set('indisponivel');
        } else if (erro instanceof HttpErrorResponse && erro.status === 400) {
          const pendencias = lerPendencias(erro.error, emails.length);
          this.errosCampos.set(pendencias.campos);
          this.erro.set(pendencias.geral || 'Revise os destinatários antes de salvar.');
        } else {
          this.erro.set('Não foi possível confirmar o salvamento da lista.');
        }
      },
    });
  }

  private podeEditar(): boolean {
    return this.estado() === 'pronta' && this.emPreparacao() && !this.salvando();
  }

  private novoItem(email: string): EmailEmEdicao {
    return { id: this.proximoId++, email };
  }

  private limparRetorno(): void {
    this.aviso.set('');
    this.erro.set('');
    this.errosCampos.set(new Map());
  }

  private focarEditor(indice: number): void {
    afterNextRender(
      () => {
        const campo = this.camposEmail()[indice]?.nativeElement;
        (campo ?? this.botaoAdicionar()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }

  private noAcessoAtual<T>(origem: Observable<T>): Observable<T> {
    return origem.pipe(takeUntil(this.mudouAcesso), takeUntilDestroyed(this.destroyRef));
  }
}
