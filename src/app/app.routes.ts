import { Routes } from '@angular/router';
import { App } from './app';
import { ConfiguracaoColetaPage } from './configuracao-coleta-page';
import { DistribuicaoPage } from './distribuicao/distribuicao';
import { EntradaGoogle } from './entrada-google';
import { Inicio } from './inicio';
import { ListaConta } from './lista-conta';
import { NovaColeta } from './nova-coleta';
import { ResultadosColetaPage } from './resultados-coleta-page';
import { CatalogoTiposPage } from './tipos-opcoes/catalogo-tipos-page';
import { TipoOpcoesPage } from './tipos-opcoes/tipo-opcoes-page';

const tituloConvite = 'Forms · Responder coleta';

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: Inicio, title: 'Forms' },
  { path: 'entrar', component: EntradaGoogle, title: 'Forms · Entrar com Google' },
  { path: 'coletas/nova', component: NovaColeta, title: 'Forms · Nova Coleta' },
  { path: 'minhas-coletas', component: ListaConta, title: 'Forms · Minhas Coletas' },
  {
    path: 'minhas-coletas/:coletaId/administracao',
    component: DistribuicaoPage,
    data: { porSessao: true },
    title: 'Forms · Administração da Coleta',
  },
  {
    path: 'minhas-coletas/:coletaId/configuracao',
    component: ConfiguracaoColetaPage,
    title: 'Forms · Configuração da Coleta',
  },
  {
    path: 'minhas-coletas/:coletaId/resultados',
    component: ResultadosColetaPage,
    title: 'Forms · Resultados da Coleta',
  },
  { path: 'convites-recebidos', component: ListaConta, title: 'Forms · Convites recebidos' },
  {
    path: 'convites-recebidos/:conviteId',
    component: App,
    data: { porSessao: true },
    title: tituloConvite,
  },
  {
    path: 'coletas/:coletaId/distribuicao',
    component: DistribuicaoPage,
    title: 'Forms · Distribuição da Coleta',
  },
  { path: 'coletas/:coletaId/formulario', component: App, title: tituloConvite },
  { path: 'tipos-de-opcoes', component: CatalogoTiposPage, title: 'Forms · Tipos de Opções' },
  {
    path: 'tipos-de-opcoes/novo',
    component: TipoOpcoesPage,
    canDeactivate: [(pagina: TipoOpcoesPage) => !pagina.cadastroPendente()],
    title: 'Forms · Cadastrar Tipo de Opções',
  },
  {
    path: 'tipos-de-opcoes/:tipoOpcoesId',
    component: TipoOpcoesPage,
    title: 'Forms · Tipo de Opções',
  },
  { path: '**', component: App, title: tituloConvite },
];
