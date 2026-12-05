import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { modosDeOpcoes, TipoOpcoesResumo, TiposOpcoesService } from './tipos-opcoes.service';

type EstadoCatalogo =
  { status: 'carregando' | 'falha' } | { status: 'carregado'; tipos: TipoOpcoesResumo[] };

@Component({
  selector: 'app-catalogo-tipos',
  imports: [RouterLink],
  template: `
    <main class="page-shell">
      <header class="intro-card">
        <div class="intro-copy">
          <span class="eyebrow">Catálogo</span>
          <h1>Tipos de Opções</h1>
          <p>Consulte conjuntos de opções reutilizáveis em Perguntas de seleção.</p>
        </div>
        <a class="secondary-button" routerLink="/tipos-de-opcoes/novo">Cadastrar Tipo de Opções</a>
      </header>
      <section class="form-panel single-panel" aria-labelledby="tipos-cadastrados">
        <h2 id="tipos-cadastrados">Tipos cadastrados</h2>
        @let consulta = estado();
        @switch (consulta.status) {
          @case ('carregando') {
            <p role="status">Carregando Tipos de Opções…</p>
          }
          @case ('falha') {
            <p role="alert">Não foi possível consultar o catálogo de Tipos de Opções.</p>
            <button class="secondary-button" type="button" (click)="carregar()">
              Tentar novamente
            </button>
          }
          @case ('carregado') {
            @if (consulta.tipos.length) {
              <ul class="list-disc space-y-2 pl-5">
                @for (tipo of consulta.tipos; track tipo.tipoOpcoesId) {
                  <li>
                    <a class="underline" [routerLink]="['/tipos-de-opcoes', tipo.tipoOpcoesId]">
                      {{ tipo.nome }}
                    </a>
                    — {{ modos[tipo.disponibilizacao] }}
                  </li>
                }
              </ul>
            } @else {
              <p role="status">Não há Tipos de Opções cadastrados no catálogo.</p>
            }
          }
        }
      </section>
    </main>
  `,
})
export class CatalogoTiposPage implements OnInit {
  private readonly api = inject(TiposOpcoesService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly modos = modosDeOpcoes;
  protected readonly estado = signal<EstadoCatalogo>({ status: 'carregando' });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set({ status: 'carregando' });
    this.api
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tipos) => this.estado.set({ status: 'carregado', tipos }),
        error: () => this.estado.set({ status: 'falha' }),
      });
  }
}
