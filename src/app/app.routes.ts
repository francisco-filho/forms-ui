import { Routes } from '@angular/router';
import { App } from './app';
import { DistribuicaoPage } from './distribuicao/distribuicao';
import { NovaColeta } from './nova-coleta';

const tituloConvite = 'Forms · Responder coleta';

export const routes: Routes = [
  { path: 'coletas/nova', component: NovaColeta, title: 'Forms · Nova Coleta' },
  {
    path: 'coletas/:coletaId/distribuicao',
    component: DistribuicaoPage,
    title: 'Forms · Distribuição da Coleta',
  },
  { path: 'coletas/:coletaId/formulario', component: App, title: tituloConvite },
  { path: '**', component: App, title: tituloConvite },
];
