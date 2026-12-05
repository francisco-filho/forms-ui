import { Component, OnInit, inject, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CatalogoOpcoes } from './catalogo-opcoes';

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
        <label class="question-label" [for]="id()">Tipo de Opções</label>
        <select class="text-control" [id]="id()" [formControl]="controle()" required>
          <option value="">Selecione um Tipo de Opções</option>
          @for (tipo of estado.tipos; track tipo.tipoOpcoesId) {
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

  ngOnInit(): void {
    if (this.catalogo.estado().status === 'inicial') this.catalogo.carregar();
  }
}
