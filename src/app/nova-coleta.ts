import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, map } from 'rxjs';
import { ConfiguradorColeta } from './configurador-coleta';
import { CriacaoColetaService } from './criacao-coleta.service';
import { criarRascunho, montarDefinicao } from './definicao-coleta';
import { linkPrivadoConfirmado } from './link-privado';
import {
  PendenciaColeta,
  localizarItens,
  mapearPendenciasApi,
  validarColeta,
} from './pendencias-coleta';
import { SessaoService } from './sessao.service';

type EstadoSessao = 'verificando' | 'desconectada' | 'conectada' | 'nao-confirmada' | 'saindo';

const INCERTEZA =
  'Não foi possível confirmar a criação. O preenchimento foi mantido e nenhum reenvio foi feito. Uma nova tentativa pode criar outra Coleta.';

@Component({
  selector: 'app-nova-coleta',
  imports: [ReactiveFormsModule, ConfiguradorColeta],
  templateUrl: './nova-coleta.html',
  styleUrl: './nova-coleta.css',
})
export class NovaColeta {
  private readonly api = inject(CriacaoColetaService);
  private readonly sessaoApi = inject(SessaoService);
  private readonly entradaInicial = !inject(Router).navigated;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly confirmacao = viewChild<ElementRef<HTMLElement>>('confirmacao');
  private readonly finalidade = viewChild<ElementRef<HTMLElement>>('finalidade');
  private readonly acaoSessao = viewChild<ElementRef<HTMLElement>>('acaoSessao');
  private readonly botaoSair = viewChild<ElementRef<HTMLElement>>('botaoSair');
  private readonly avisoSaida = viewChild<ElementRef<HTMLElement>>('avisoSaida');
  protected readonly entradaUrl = this.sessaoApi.entradaUrl;
  protected readonly entradaNaoConcluida = signal(
    inject(ActivatedRoute).snapshot.queryParamMap.get('entrada') === 'nao-concluida',
  );
  protected readonly sessao = signal<EstadoSessao>('verificando');
  protected readonly confirmarSaida = signal(false);
  protected readonly saidaIncerta = signal(false);
  protected readonly retomadaPendente = signal(false);
  protected readonly manterConteudo = computed(
    () =>
      this.sessao() === 'conectada' ||
      this.sessao() === 'saindo' ||
      this.saidaIncerta() ||
      this.retomadaPendente(),
  );
  protected readonly rascunho = criarRascunho();
  private readonly valores = toSignal(
    this.rascunho.valueChanges.pipe(map(() => this.rascunho.getRawValue())),
    {
      initialValue: this.rascunho.getRawValue(),
    },
  );
  protected readonly pendenciasLocais = computed(() => validarColeta(this.valores()));
  private readonly pendenciasRecebidas = signal<PendenciaColeta[]>([]);
  private readonly locais = computed(() => localizarItens(this.valores()));
  protected readonly pendenciasApi = computed(() =>
    this.pendenciasRecebidas().filter((item) => !item.formularioId || this.localDaPendencia(item)),
  );
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');
  protected readonly linkPrivado = signal('');
  protected readonly avisoCopia = signal('');
  protected readonly editorBloqueado = computed(
    () => this.sessao() !== 'conectada' || this.confirmarSaida() || this.enviando(),
  );
  protected readonly podeCriar = computed(
    () => !this.editorBloqueado() && !this.linkPrivado() && !this.pendenciasLocais().length,
  );

  constructor() {
    this.consultarSessao();
  }

  protected verificarSessao(): void {
    const estado = this.sessao();
    if (estado !== 'nao-confirmada' && !(estado === 'desconectada' && this.retomadaPendente())) {
      return;
    }
    this.sessao.set('verificando');
    this.consultarSessao();
  }

  private consultarSessao(): void {
    const sessao =
      this.entradaInicial &&
      !this.entradaNaoConcluida() &&
      !this.retomadaPendente() &&
      !this.saidaIncerta()
        ? this.sessaoApi.consultarEntrada()
        : this.sessaoApi.consultar();
    sessao.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (autenticada) => {
        if (!autenticada && this.saidaIncerta()) {
          this.concluirSaida();
          return;
        }
        if (autenticada) {
          this.entradaNaoConcluida.set(false);
          this.retomadaPendente.set(false);
        }
        this.saidaIncerta.set(false);
        this.sessao.set(autenticada ? 'conectada' : 'desconectada');
        this.focarAcaoSessao();
      },
      error: () => this.sessaoNaoConfirmada(),
    });
  }

  protected pedirSaida(): void {
    if (this.editorBloqueado()) return;
    const { finalidade, formularios } = this.valores();
    if (finalidade.length || formularios.length || this.linkPrivado()) {
      this.confirmarSaida.set(true);
      this.focar(this.avisoSaida);
    } else {
      this.sair();
    }
  }

  protected cancelarSaida(): void {
    this.confirmarSaida.set(false);
    this.focar(this.botaoSair);
  }

  protected sair(): void {
    if (this.sessao() !== 'conectada' || this.enviando()) return;
    this.confirmarSaida.set(false);
    this.sessao.set('saindo');
    this.sessaoApi
      .sair()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (confirmada) => {
          if (confirmada) this.concluirSaida();
          else this.saidaNaoConfirmada();
        },
        error: () => this.saidaNaoConfirmada(),
      });
  }

  private concluirSaida(): void {
    this.rascunho.controls.formularios.clear();
    this.rascunho.reset();
    this.pendenciasRecebidas.set([]);
    this.erro.set('');
    this.linkPrivado.set('');
    this.avisoCopia.set('');
    this.entradaNaoConcluida.set(false);
    this.saidaIncerta.set(false);
    this.sessao.set('desconectada');
    this.focarAcaoSessao();
  }

  private saidaNaoConfirmada(): void {
    this.saidaIncerta.set(true);
    this.sessaoNaoConfirmada();
  }

  private sessaoNaoConfirmada(): void {
    this.sessao.set('nao-confirmada');
    this.focarAcaoSessao();
  }

  private focarAcaoSessao(): void {
    this.focar(() => this.acaoSessao() ?? this.confirmacao() ?? this.finalidade());
  }

  private focar(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected localDaPendencia({ formularioId, perguntaId }: PendenciaColeta): string | undefined {
    const id = perguntaId ?? formularioId;
    return id ? this.locais().get(id) : undefined;
  }

  protected criar(): void {
    if (!this.podeCriar()) return;
    const enviado = this.valores();
    this.erro.set('');
    this.pendenciasRecebidas.set([]);
    this.enviando.set(true);
    this.api
      .criar(montarDefinicao(enviado))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: (resposta) => {
          const link = linkPrivadoConfirmado(resposta);
          if (!link) {
            this.erro.set(INCERTEZA);
            return;
          }
          this.linkPrivado.set(link);
          this.focar(this.confirmacao);
        },
        error: (erro: unknown) => {
          if (erro instanceof HttpErrorResponse && erro.status === 401) {
            this.retomadaPendente.set(true);
            this.sessao.set('desconectada');
            this.focarAcaoSessao();
          } else if (erro instanceof HttpErrorResponse && erro.status === 400) {
            this.pendenciasRecebidas.set(mapearPendenciasApi(erro.error, enviado));
            this.erro.set(
              'A API rejeitou a definição enviada. Revise o preenchimento antes de tentar novamente.',
            );
          } else {
            this.erro.set(INCERTEZA);
          }
        },
      });
  }

  protected async copiarLink(campo: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.linkPrivado());
      if (campo.isConnected) this.avisoCopia.set('Link copiado.');
    } catch {
      if (!campo.isConnected) return;
      campo.focus();
      campo.select();
      this.avisoCopia.set('Não foi possível copiar automaticamente. Copie o link selecionado.');
    }
  }
}
