import { DOCUMENT } from '@angular/common';
import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { AbstractControl, FormArray, ReactiveFormsModule } from '@angular/forms';
import {
  FormularioForm,
  PerguntaForm,
  criarFormulario,
  criarOpcao,
  criarPergunta,
  ehSelecao,
} from './definicao-coleta';
import { CatalogoOpcoes } from './catalogo-opcoes';
import { PendenciaColeta } from './pendencias-coleta';
import { SeletorTipoOpcoes } from './seletor-tipo-opcoes';

@Component({
  selector: 'app-configurador-coleta',
  imports: [ReactiveFormsModule, SeletorTipoOpcoes],
  providers: [CatalogoOpcoes],
  templateUrl: './configurador-coleta.html',
  styleUrl: './configurador-coleta.css',
})
export class ConfiguradorColeta {
  readonly formularios = input.required<FormArray<FormularioForm>>();
  readonly pendencias = input<PendenciaColeta[]>([]);
  readonly pendenciasLocais = input<PendenciaColeta[]>([]);
  private readonly todasPendencias = computed(() => [
    ...this.pendencias(),
    ...this.pendenciasLocais(),
  ]);
  private readonly ativoId = signal<string | null>(null);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private proximoId = 0;
  protected readonly ehSelecao = ehSelecao;

  protected get ativo(): FormularioForm | undefined {
    return this.formularios().controls.find(
      (formulario) => formulario.controls.id.value === this.ativoId(),
    );
  }

  protected nome(formulario: FormularioForm): string {
    return (
      formulario.controls.titulo.value.trim() ||
      `Formulário ${this.formularios().controls.indexOf(formulario) + 1}`
    );
  }

  protected temPendencias(formularioId: string): boolean {
    return this.todasPendencias().some((item) => item.formularioId === formularioId);
  }

  protected pendenciasDoFormulario(formularioId: string): PendenciaColeta[] {
    return this.pendencias().filter(
      (item) => item.formularioId === formularioId && !item.perguntaId,
    );
  }

  protected pendenciasDaPergunta(perguntaId: string): PendenciaColeta[] {
    return this.todasPendencias().filter((item) => item.perguntaId === perguntaId);
  }

  protected selecionar(formulario: FormularioForm): void {
    this.ativoId.set(formulario.controls.id.value);
  }

  protected adicionarFormulario(): void {
    const formulario = criarFormulario(this.novoId('formulario'));
    this.formularios().push(formulario);
    this.selecionar(formulario);
    this.focar(`${formulario.controls.id.value}-titulo`);
  }

  protected removerFormulario(indice: number): void {
    const formulario = this.formularios().at(indice);
    this.formularios().removeAt(indice);
    const vizinho = this.formularios().controls[indice] ?? this.formularios().controls[indice - 1];
    if (formulario.controls.id.value === this.ativoId())
      this.ativoId.set(vizinho?.controls.id.value ?? null);
    this.focar(vizinho?.controls.id.value ?? 'adicionar-formulario');
  }

  protected moverFormulario(indice: number, passo: -1 | 1): void {
    const formulario = this.formularios().at(indice);
    const id = formulario.controls.id.value;
    this.mover(this.formularios(), formulario, indice, passo, id, id);
  }

  protected adicionarPergunta(formulario: FormularioForm): void {
    const id = this.novoId('pergunta');
    formulario.controls.campos.push(criarPergunta(id));
    this.focar(`${id}-rotulo`);
  }

  protected removerPergunta(formulario: FormularioForm, indice: number): void {
    const perguntas = formulario.controls.campos;
    perguntas.removeAt(indice);
    const vizinha = perguntas.controls[indice] ?? perguntas.controls[indice - 1];
    this.focar(
      vizinha ? `${vizinha.controls.id.value}-rotulo` : `${formulario.controls.id.value}-adicionar`,
    );
  }

  protected moverPergunta(formulario: FormularioForm, indice: number, passo: -1 | 1): void {
    const perguntas = formulario.controls.campos;
    const pergunta = perguntas.at(indice);
    const id = pergunta.controls.id.value;
    this.mover(perguntas, pergunta, indice, passo, id, `${id}-rotulo`);
  }

  protected ajustarApresentacao(pergunta: PerguntaForm): void {
    const { tipo, apresentacao } = pergunta.controls;
    if (apresentacao.value !== 'COMBOBOX' && this.ehSelecao(tipo.value)) {
      apresentacao.setValue(tipo.value === 'SELECAO_MULTIPLA' ? 'CAIXAS_SELECAO' : 'BOTOES_RADIO');
    }
  }

  protected adicionarOpcao(pergunta: PerguntaForm): void {
    const opcoes = pergunta.controls.opcoes;
    opcoes.push(criarOpcao());
    this.focar(`${pergunta.controls.id.value}-opcao-${opcoes.length - 1}`);
  }

  protected removerOpcao(pergunta: PerguntaForm, indice: number): void {
    const opcoes = pergunta.controls.opcoes;
    const id = pergunta.controls.id.value;
    opcoes.removeAt(indice);
    this.focar(
      opcoes.length ? `${id}-opcao-${Math.min(indice, opcoes.length - 1)}` : `${id}-adicionar`,
    );
  }

  private mover<T extends AbstractControl>(
    lista: FormArray<T>,
    item: T,
    indice: number,
    passo: -1 | 1,
    id: string,
    focoAlternativo: string,
  ): void {
    const destino = indice + passo;
    if (destino < 0 || destino >= lista.length) return;
    lista.removeAt(indice, { emitEvent: false });
    lista.insert(destino, item);
    const proximo = destino + passo;
    this.focar(proximo >= 0 && proximo < lista.length ? `${id}-mover-${passo}` : focoAlternativo);
  }

  private novoId(prefixo: string): string {
    return `${prefixo}-${++this.proximoId}`;
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), { injector: this.injector });
  }
}
