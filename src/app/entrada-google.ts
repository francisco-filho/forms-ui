import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SessaoService } from './sessao.service';

@Component({
  selector: 'app-entrada-google',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<main class="page-shell"><p role="status">Abrindo a entrada com Google…</p></main>`,
})
export class EntradaGoogle {
  constructor() {
    const janela = inject(DOCUMENT).defaultView;
    const sessao = inject(SessaoService);
    const solicitado = inject(ActivatedRoute).snapshot.queryParamMap.get('destino');
    const destino =
      solicitado === 'minhas-coletas' || solicitado === 'convites-recebidos'
        ? solicitado
        : 'nova-coleta';
    // A própria aba que inicia o redirecionamento registra a tentativa, inclusive em nova aba.
    afterNextRender(() => janela?.location.replace(sessao.prepararEntrada(destino)));
  }
}
