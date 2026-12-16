import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-inicio',
  imports: [RouterLink],
  template: `
    <main class="page-shell">
      <header class="intro-card">
        <div class="intro-copy">
          <h1>Forms</h1>
        </div>
      </header>
      <nav class="flex flex-wrap gap-3" aria-label="Ações principais">
        <a class="secondary-button" routerLink="/coletas/nova">Criar Coleta</a>
        <a class="secondary-button" routerLink="/minhas-coletas">Minhas Coletas</a>
        <a class="secondary-button" routerLink="/convites-recebidos">Convites recebidos</a>
        <a class="secondary-button" routerLink="/tipos-de-opcoes">Tipos de Opções</a>
      </nav>
    </main>
  `,
})
export class Inicio {}
