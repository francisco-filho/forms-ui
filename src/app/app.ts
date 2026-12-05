import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Campo, FormularioService, DefinicaoConvite, FormularioPublicado, Opcao, ValorResposta, mensagemErroConvite } from './formulario.service';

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
  protected readonly errosCampos = signal<Record<string, string>>({});
  protected readonly respostas = signal<Record<string, Record<string, { texto: string; opcoes: string[] }>>>({});
  protected readonly opcoesRemotas = signal<Record<string, { opcoes: Opcao[]; carregando: boolean; erro: boolean }>>({});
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

  protected valor(campo: Campo): { texto: string; opcoes: string[] } {
    return this.respostas()[this.formularioAtivoId() ?? '']?.[campo.id] ?? { texto: '', opcoes: [] };
  }

  protected lerTexto(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected lerMarcado(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected alterarTexto(campo: Campo, texto: string): void {
    this.atualizarValor(campo, { ...this.valor(campo), texto });
  }

  protected alterarOpcao(campo: Campo, opcaoId: string, selecionado: boolean): void {
    const atuais = this.valor(campo).opcoes;
    const opcao = this.opcoesPara(campo).find((item) => item.id === opcaoId);
    const declaracao = opcao?.classificacao !== 'COMUM';
    const novo = selecionado
      ? declaracao || campo.tipo === 'SELECAO_UNICA'
        ? [opcaoId]
        : [...atuais.filter((id) => this.classificacaoOpcao(campo, id) === 'COMUM'), opcaoId]
      : atuais.filter((id) => id !== opcaoId);
    this.atualizarValor(campo, { ...this.valor(campo), opcoes: [...new Set(novo)] });
  }

  protected atualizarSelecao(campo: Campo, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const selecionadas = Array.from(select.selectedOptions).map((option) => option.value);
    const especiais = selecionadas.filter((id) => this.classificacaoOpcao(campo, id) !== 'COMUM');
    this.atualizarValor(campo, { ...this.valor(campo), opcoes: especiais.length ? especiais.slice(0, 1) : selecionadas });
  }

  protected aoInteragirComOpcoes(campo: Campo): void {
    const formularioId = this.formularioAtivoId();
    if (!formularioId || campo.disponibilizacao !== 'SOB_DEMANDA' || this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]) return;
    const chave = this.chaveOpcao(formularioId, campo.id);
    this.opcoesRemotas.update((atuais) => ({ ...atuais, [chave]: { opcoes: [], carregando: true, erro: false } }));
    this.formulariosApi.opcoes(this.coletaId, formularioId, campo.id, this.credencial).subscribe({
      next: (opcoes) => this.opcoesRemotas.update((atuais) => ({ ...atuais, [chave]: { opcoes, carregando: false, erro: false } })),
      error: () => this.opcoesRemotas.update((atuais) => ({ ...atuais, [chave]: { opcoes: [], carregando: false, erro: true } })),
    });
  }

  protected tentarOpcoesNovamente(campo: Campo): void {
    const formularioId = this.formularioAtivoId();
    if (!formularioId) return;
    this.opcoesRemotas.update((atuais) => {
      const { [this.chaveOpcao(formularioId, campo.id)]: _, ...resto } = atuais;
      return resto;
    });
    this.aoInteragirComOpcoes(campo);
  }

  protected opcoesPara(campo: Campo): Opcao[] {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return campo.opcoes ?? [];
    const formularioId = this.formularioAtivoId() ?? '';
    return this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]?.opcoes ?? [];
  }

  protected statusOpcoes(campo: Campo): 'carregando' | 'erro' | 'pronto' | 'aguardando' {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return 'pronto';
    const estado = this.opcoesRemotas()[this.chaveOpcao(this.formularioAtivoId() ?? '', campo.id)];
    return estado?.carregando ? 'carregando' : estado?.erro ? 'erro' : estado ? 'pronto' : 'aguardando';
  }

  protected limiteSelecao(campo: Campo): string {
    const limites = [campo.minimoSelecoes ? `mínimo ${campo.minimoSelecoes}` : '', campo.maximoSelecoes ? `máximo ${campo.maximoSelecoes}` : ''].filter(Boolean);
    return limites.join(' · ');
  }

  private classificacaoOpcao(campo: Campo, id: string): string | undefined {
    return this.opcoesPara(campo).find((opcao) => opcao.id === id)?.classificacao;
  }

  private chaveOpcao(formularioId: string, campoId: string): string {
    return `${formularioId}:${campoId}`;
  }

  private atualizarValor(campo: Campo, valor: { texto: string; opcoes: string[] }): void {
    const formularioId = this.formularioAtivoId();
    if (!formularioId) return;
    this.respostas.update((atuais) => ({
      ...atuais,
      [formularioId]: { ...atuais[formularioId], [campo.id]: valor },
    }));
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
    const formulario = this.formularioAtivo;
    if (!formulario || this.somenteLeitura || this.concluindo()) return;
    this.aviso.set('');
    const erros = this.validar(formulario);
    this.errosCampos.set(erros);
    if (Object.keys(erros).length) {
      this.aviso.set('Revise as perguntas indicadas antes de enviar.');
      document.getElementById(`question-${Object.keys(erros)[0]}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      document.getElementById(`field-error-${Object.keys(erros)[0]}`)?.focus();
      return;
    }

    const valores = this.respostas()[formulario.formularioId] ?? {};
    const respostas = formulario.campos.flatMap<ValorResposta>((campo) => {
      const valor = valores[campo.id];
      if (!valor) return [];
      if (campo.tipo.startsWith('TEXTO')) return valor.texto.trim() ? [{ campoId: campo.id, valor: valor.texto }] : [];
      return valor.opcoes.length ? [{ campoId: campo.id, opcaoIds: valor.opcoes }] : [];
    });
    this.concluindo.set(true);
    this.formulariosApi.submeter(this.coletaId, formulario.formularioId, this.credencial, formulario.versaoId, respostas).subscribe({
      next: (resultado) => {
        this.definicao.update((definicao) => definicao ? {
          ...definicao,
          participacaoCompleta: resultado.participacaoCompleta,
          formularios: definicao.formularios.map((item) => item.formularioId === formulario.formularioId
            ? { ...item, formularioConcluido: resultado.formularioConcluido }
            : item),
        } : definicao);
        this.concluindo.set(false);
        this.errosCampos.set({});
        this.aviso.set('Formulário enviado com sucesso.');
      },
      error: (error: unknown) => {
        this.concluindo.set(false);
        if (error instanceof HttpErrorResponse && error.status === 400) {
          this.errosCampos.set(this.mapearPendencias(error));
          this.aviso.set('A resposta não foi aceita. Revise as perguntas indicadas; suas respostas foram mantidas.');
        } else if (error instanceof HttpErrorResponse && error.status === 409) {
          this.aviso.set('O estado da coleta mudou. Atualizamos o progresso; confira o formulário antes de continuar.');
          this.carregarDefinicao();
        } else {
          this.aviso.set('Não foi possível enviar suas respostas. Tente novamente; seus dados continuam nesta página.');
        }
      },
    });
  }

  protected erroCampo(campoId: string): string {
    return this.errosCampos()[campoId] ?? '';
  }

  private validar(formulario: FormularioPublicado): Record<string, string> {
    const erros: Record<string, string> = {};
    const valores = this.respostas()[formulario.formularioId] ?? {};
    for (const campo of formulario.campos) {
      const resposta = valores[campo.id];
      if (campo.tipo.startsWith('TEXTO')) {
        const texto = resposta?.texto ?? '';
        if (campo.obrigatorio && !texto.trim()) erros[campo.id] = 'Esta pergunta é obrigatória.';
        else if (campo.tipo === 'TEXTO_CURTO' && /[\r\n]/.test(texto)) erros[campo.id] = 'Use apenas uma linha nesta resposta.';
        continue;
      }
      const escolhas = resposta?.opcoes ?? [];
      const opcoes = this.opcoesParaCampo(formulario.formularioId, campo);
      const especiais = escolhas.filter((id) => opcoes.find((opcao) => opcao.id === id)?.classificacao !== 'COMUM');
      if (especiais.length > 1 || (especiais.length && escolhas.length > 1)) {
        erros[campo.id] = 'Uma declaração deve ser selecionada sozinha.';
      } else if (campo.obrigatorio && !escolhas.length) {
        erros[campo.id] = 'Escolha uma opção para continuar.';
      } else if (campo.tipo === 'SELECAO_UNICA' && escolhas.length > 1) {
        erros[campo.id] = 'Escolha apenas uma opção.';
      } else if (escolhas.some((id) => !opcoes.some((opcao) => opcao.id === id))) {
        erros[campo.id] = 'Uma opção selecionada não está mais disponível.';
      } else if (escolhas.length && !especiais.length) {
        const minimo = campo.minimoSelecoes ?? (campo.obrigatorio && campo.tipo === 'SELECAO_MULTIPLA' ? 1 : 0);
        if (escolhas.length < minimo) erros[campo.id] = `Selecione pelo menos ${minimo} opção(ões).`;
        else if (campo.maximoSelecoes && escolhas.length > campo.maximoSelecoes) erros[campo.id] = `Selecione no máximo ${campo.maximoSelecoes} opção(ões).`;
      }
    }
    return erros;
  }

  private opcoesParaCampo(formularioId: string, campo: Campo): Opcao[] {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return campo.opcoes ?? [];
    return this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]?.opcoes ?? [];
  }

  private mapearPendencias(error: HttpErrorResponse): Record<string, string> {
    const pendencias = error.error?.pendencias;
    if (!Array.isArray(pendencias)) return {};
    const erros: Record<string, string> = {};
    for (const pendencia of pendencias) {
      if (typeof pendencia?.campoId === 'string') erros[pendencia.campoId] = 'Esta resposta precisa ser revisada.';
    }
    return erros;
  }

  protected lerColetaId(): string {
    const match = window.location.pathname.match(/\/coletas\/([^/]+)\/formulario\/?$/);
    return match ? decodeURIComponent(match[1]) : '';
  }
}
