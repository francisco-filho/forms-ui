import {
  Component,
  Injector,
  OnChanges,
  SimpleChanges,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { DefinicaoTipoOpcoes, classificacoesDeOpcoes, modosDeOpcoes } from './tipos-opcoes.service';

function controle<T>(value: T): FormControl<T> {
  return new FormControl(value, { nonNullable: true });
}

function criarOpcao(
  opcao: DefinicaoTipoOpcoes['opcoes'][number] = { rotulo: '', classificacao: 'COMUM' },
) {
  return new FormGroup({
    id: new FormControl(opcao.id ?? null),
    rotulo: controle(opcao.rotulo),
    classificacao: controle(opcao.classificacao),
  });
}

@Component({
  selector: 'app-editor-tipo-opcoes',
  imports: [ReactiveFormsModule],
  templateUrl: './editor-tipo-opcoes.html',
})
export class EditorTipoOpcoes implements OnChanges {
  readonly definicao = input<DefinicaoTipoOpcoes | null>(null);
  readonly salvando = input.required<boolean>();
  readonly pendencias = input.required<ReadonlyMap<string, string>>();
  readonly salvar = output<DefinicaoTipoOpcoes>();
  readonly alterarOpcoes = output<void>();

  private readonly injector = inject(Injector);
  protected readonly classificacoes = classificacoesDeOpcoes;
  protected readonly modos = modosDeOpcoes;
  protected readonly opcoes = new FormArray([criarOpcao()]);
  protected readonly form = new FormGroup({
    nome: controle(''),
    disponibilizacao: controle<DefinicaoTipoOpcoes['disponibilizacao']>('IMEDIATA'),
    opcoes: this.opcoes,
  });

  ngOnChanges(changes: SimpleChanges<EditorTipoOpcoes>): void {
    const definicao = this.definicao();
    if (changes.definicao && definicao) {
      const { nome, disponibilizacao, opcoes } = definicao;
      this.form.controls.nome.setValue(nome);
      this.form.controls.disponibilizacao.setValue(disponibilizacao);
      this.opcoes.clear();
      opcoes.forEach((opcao) => this.opcoes.push(criarOpcao(opcao)));
    }
  }

  protected enviar(): void {
    if (this.salvando() || this.form.invalid) return;
    const { nome, disponibilizacao, opcoes } = this.form.getRawValue();
    this.salvar.emit({
      nome,
      disponibilizacao,
      opcoes: opcoes.map(({ id, rotulo, classificacao }) => ({
        ...(id === null ? {} : { id }),
        rotulo,
        classificacao,
      })),
    });
  }

  protected adicionar(): void {
    if (this.salvando()) return;
    this.opcoes.push(criarOpcao());
    this.focarRotulo(this.opcoes.length - 1);
    this.alterarOpcoes.emit();
  }

  protected remover(indice: number): void {
    if (this.salvando() || this.opcoes.length <= 1) return;
    this.opcoes.removeAt(indice);
    this.focarRotulo(Math.min(indice, this.opcoes.length - 1));
    this.alterarOpcoes.emit();
  }

  protected mover(indice: number, destino: number): void {
    if (this.salvando() || destino < 0 || destino >= this.opcoes.length) return;
    const opcao = this.opcoes.at(indice);
    this.opcoes.removeAt(indice);
    this.opcoes.insert(destino, opcao);
    this.focarRotulo(destino);
    this.alterarOpcoes.emit();
  }

  private focarRotulo(indice: number): void {
    afterNextRender(() => document.getElementById(`rotulo-tipo-${indice}`)?.focus(), {
      injector: this.injector,
    });
  }
}
