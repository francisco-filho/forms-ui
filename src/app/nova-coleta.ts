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
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly confirmacao = viewChild<ElementRef<HTMLElement>>('confirmacao');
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
  protected readonly podeCriar = computed(
    () => !this.enviando() && !this.linkPrivado() && !this.pendenciasLocais().length,
  );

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
          afterNextRender(() => this.confirmacao()?.nativeElement.focus(), {
            injector: this.injector,
          });
        },
        error: (erro: unknown) => {
          if (erro instanceof HttpErrorResponse && erro.status === 400) {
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
      this.avisoCopia.set('Link copiado.');
    } catch {
      campo.focus();
      campo.select();
      this.avisoCopia.set('Não foi possível copiar automaticamente. Copie o link selecionado.');
    }
  }
}
