import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { startWith, switchMap } from 'rxjs';
import { CatalogoOpcoes } from './catalogo-opcoes';

function normalizar(nome: string): string {
  return nome.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
}

@Component({
  selector: 'app-seletor-tipo-opcoes',
  imports: [ReactiveFormsModule],
  template: `
    @let estado = catalogo.estado();
    @if (estado.status === 'carregando') {
      <p role="status">Carregando Tipos de Opções…</p>
    } @else if (estado.status === 'falha') {
      <p class="field-error" role="alert">
        Não foi possível consultar o catálogo de Tipos de Opções.
      </p>
      <button class="secondary-button" type="button" (click)="catalogo.carregar()">
        Tentar carregar catálogo novamente
      </button>
    } @else if (estado.status === 'carregado') {
      @if (estado.tipos.length) {
        <label class="question-label" [for]="id() + '-busca'"
          >Buscar Tipo de Opções pelo nome</label
        >
        <input
          #campoBusca
          class="text-control"
          type="search"
          [id]="id() + '-busca'"
          (input)="busca.set(campoBusca.value)"
          (keydown.enter)="$event.preventDefault()"
        />
        @let resultado = resultados();
        @if (!resultado.encontrados.length) {
          <p role="status">Nenhum Tipo de Opções corresponde à busca.</p>
        }
        <label class="question-label" [for]="id()">Tipo de Opções</label>
        <select class="text-control" [id]="id()" [formControl]="controle()" required>
          <option value="">Selecione um Tipo de Opções</option>
          @if (resultado.selecionadoForaDaBusca; as tipo) {
            <option [value]="tipo.tipoOpcoesId">{{ tipo.nome }} (selecionado)</option>
          }
          @for (tipo of resultado.encontrados; track tipo.tipoOpcoesId) {
            <option [value]="tipo.tipoOpcoesId">{{ tipo.nome }}</option>
          }
        </select>
      } @else {
        <p role="status">Não há Tipos de Opções cadastrados no catálogo.</p>
      }
    }
  `,
})
export class SeletorTipoOpcoes implements OnInit {
  readonly id = input.required<string>();
  readonly controle = input.required<FormControl<string>>();
  protected readonly catalogo = inject(CatalogoOpcoes);
  protected readonly busca = signal('');
  private readonly selecionado = toSignal(
    toObservable(this.controle).pipe(
      switchMap((controle) => controle.valueChanges.pipe(startWith(controle.value))),
    ),
  );
  protected readonly resultados = computed(() => {
    const estado = this.catalogo.estado();
    const tipos = estado.status === 'carregado' ? estado.tipos : [];
    const termo = normalizar(this.busca());
    const encontrados = tipos.filter(({ nome }) => normalizar(nome).includes(termo));
    const selecionado = this.selecionado();
    return {
      encontrados,
      selecionadoForaDaBusca: encontrados.some(({ tipoOpcoesId }) => tipoOpcoesId === selecionado)
        ? undefined
        : tipos.find(({ tipoOpcoesId }) => tipoOpcoesId === selecionado),
    };
  });

  ngOnInit(): void {
    if (this.catalogo.estado().status === 'inicial') this.catalogo.carregar();
  }
}
