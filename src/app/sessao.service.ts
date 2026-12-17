import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { EMPTY, Observable, Subject, filter, fromEvent, map, merge, tap } from 'rxjs';
import { ConfigService } from './config.service';

export type DestinoEntrada = 'minhas-coletas' | 'convites-recebidos';

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private readonly url = inject(ConfigService).apiUrlMesmaOrigem('/sessao');
  private readonly janela = inject(DOCUMENT).defaultView;
  private readonly canal = this.janela?.BroadcastChannel
    ? new this.janela.BroadcastChannel('forms-sessao')
    : null;
  private readonly saiu = new Subject<void>();
  private entradaComunicada = false;
  readonly entradaUrl = `${this.url}/entrar`;
  readonly revalidar = merge(
    this.saiu,
    this.canal
      ? fromEvent<MessageEvent<unknown>>(this.canal, 'message').pipe(
          filter((evento) => evento.data === 'sessao-alterada'),
          map(() => undefined),
        )
      : EMPTY,
    this.janela
      ? fromEvent<PageTransitionEvent>(this.janela, 'pageshow').pipe(
          filter((evento) => evento.persisted),
          map(() => undefined),
        )
      : EMPTY,
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.canal?.close());
  }

  entradaPara(destino: DestinoEntrada): string {
    return `${this.entradaUrl}?destino=${destino}`;
  }

  consultar(): Observable<boolean> {
    return this.http
      .get<{ autenticada: boolean }>(this.url, {
        observe: 'response',
        cache: 'no-store',
      })
      .pipe(
        map(({ status, body }) => {
          if (status !== 200 || typeof body?.autenticada !== 'boolean') {
            throw new Error('Resposta de sessão inválida');
          }
          return body.autenticada;
        }),
      );
  }

  consultarEntrada(): Observable<boolean> {
    return this.consultar().pipe(
      tap((autenticada) => {
        // O retorno de sucesso não identifica a sessão. Confirme a entrada no novo documento
        // e invalide as leituras das outras abas uma vez, sem emitir durante revalidações.
        if (!autenticada || this.entradaComunicada) return;
        this.entradaComunicada = true;
        this.canal?.postMessage('sessao-alterada');
      }),
    );
  }

  sair(): Observable<boolean> {
    return this.http
      .post<unknown>(`${this.url}/sair`, null, {
        observe: 'response',
        cache: 'no-store',
      })
      .pipe(
        map(({ status }) => status === 204),
        tap((confirmada) => {
          if (!confirmada) return;
          this.saiu.next();
          this.canal?.postMessage('sessao-alterada');
        }),
      );
  }
}
