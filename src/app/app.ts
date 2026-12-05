import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormularioService, DefinicaoConvite, FormularioPublicado, mensagemErroConvite } from './formulario.service';

@Component({
  selector: 'app-root',
  imports: [DatePipe, NgTemplateOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly formulariosApi = inject(FormularioService);
  protected readonly definicao = signal<DefinicaoConvite | null>(null);
  protected readonly formularioAtivoId = signal<string | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal('');
  protected readonly encerrada = signal(false);
  protected readonly concluindo = signal(false);
  protected readonly aviso = signal('');
  protected credencial = '';
  private coletaId = '';

  ngOnInit(): void {
    this.coletaId = this.lerColetaId();
    this.credencial = decodeURIComponent(window.location.hash.slice(1));
    if (this.credencial) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (!this.coletaId || !this.credencial) {
      this.erro.set('Este convite não está disponível. Verifique o endereço ou solicite um novo convite.');
      this.carregando.set(false);
      return;
    }
    this.carregarDefinicao();
  }

  protected get formularios(): FormularioPublicado[] {
    return this.definicao()?.formularios ?? [];
  }

  protected get formularioAtivo(): FormularioPublicado | undefined {
    return this.formularios.find((formulario) => formulario.formularioId === this.formularioAtivoId());
  }

  protected get somenteLeitura(): boolean {
    return this.encerrada() || !!this.formularioAtivo?.formularioConcluido;
  }

  protected formulariosConcluidos(): number {
    return this.formularios.filter((formulario) => formulario.formularioConcluido).length;
  }

  protected moverAba(indice: number, direcao: number): void {
    const destino = (indice + direcao + this.formularios.length) % this.formularios.length;
    const id = this.formularios[destino]?.formularioId;
    if (id) {
      this.selecionarFormulario(id);
      document.getElementById(`tab-${id}`)?.focus();
    }
  }

  protected tipoPergunta(tipo: string): string {
    return ({ TEXTO_CURTO: 'Texto curto', TEXTO_AMPLO: 'Texto longo', SELECAO_UNICA: 'Seleção única', SELECAO_MULTIPLA: 'Seleção múltipla' } as Record<string, string>)[tipo] ?? '';
  }

  protected selecionarFormulario(formularioId: string): void {
    this.formularioAtivoId.set(formularioId);
    this.aviso.set('');
  }

  protected carregarDefinicao(): void {
    this.carregando.set(true);
    this.erro.set('');
    this.formulariosApi.consultar(this.coletaId, this.credencial).subscribe({
      next: (definicao) => {
        this.definicao.set(definicao);
        this.encerrada.set(definicao.estadoParticipacao === 'ENCERRADA');
        this.formularioAtivoId.update((atual) =>
          atual && definicao.formularios.some((item) => item.formularioId === atual)
            ? atual
            : definicao.formularios[0]?.formularioId ?? null,
        );
        this.carregando.set(false);
      },
      error: (error: unknown) => {
        this.erro.set(mensagemErroConvite(error));
        this.carregando.set(false);
      },
    });
  }

  protected reenviar(): void {
    this.carregarDefinicao();
  }

  protected submeter(): void {
    // Submission is enabled with the declarative form controls in the next implementation step.
  }

  protected lerColetaId(): string {
    const match = window.location.pathname.match(/\/coletas\/([^/]+)\/formulario\/?$/);
    return match ? decodeURIComponent(match[1]) : '';
  }
}
