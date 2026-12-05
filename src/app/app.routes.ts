import { Routes } from '@angular/router';
import { App } from './app';

export const routes: Routes = [
  { path: 'coletas/:coletaId/formulario', component: App },
  { path: '**', component: App },
];
