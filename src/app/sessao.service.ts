import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { EMPTY, Observable, Subject, defer, filter, fromEvent, map, merge, tap } from 'rxjs';
import { ConfigService } from './config.service';

export type DestinoEntrada = 'nova-coleta' | 'minhas-coletas' | 'convites-recebidos';

interface TentativaEntrada {
  destino: DestinoEntrada;
  expiraEm: number;
}

const CHAVE_ENTRADA = 'forms:tentativa-entrada';
const DURACAO_ENTRADA = 10 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private readonly url = inject(ConfigService).apiUrlMesmaOrigem('/sessao');
  private readonly janela = inject(DOCUMENT).defaultView;
  private readonly canal = this.janela?.BroadcastChannel
    ? new this.janela.BroadcastChannel('forms-sessao')
    : null;
  private readonly saiu = new Subject<void>();
  private retornoPendente?: TentativaEntrada;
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
    return this.urlComDestino('/entrar', destino);
  }

  prepararEntrada(destino: DestinoEntrada): string {
    this.retornoPendente = undefined;
    const tentativa: TentativaEntrada = { destino, expiraEm: Date.now() + DURACAO_ENTRADA };
    try {
      this.janela?.sessionStorage.setItem(CHAVE_ENTRADA, JSON.stringify(tentativa));
    } catch {
      // O login continua se o armazenamento da aba estiver indisponível.
    }
    return this.urlComDestino(`${this.url}/entrar`, destino);
  }

  private urlComDestino(url: string, destino: DestinoEntrada): string {
    return destino === 'nova-coleta' ? url : `${url}?destino=${destino}`;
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

  consultarRetorno(destino: DestinoEntrada, entradaNaoConcluida: boolean): Observable<boolean> {
    return defer(() => {
      const tentativa = this.retornoPendente ?? this.consumirTentativa();
      const retorno =
        !entradaNaoConcluida && tentativa?.destino === destino && tentativa.expiraEm > Date.now()
          ? tentativa
          : undefined;
      this.retornoPendente = retorno;
      return this.consultar().pipe(
        tap((autenticada) => {
          if (!retorno || retorno !== this.retornoPendente) return;
          this.retornoPendente = undefined;
          if (autenticada && retorno.expiraEm > Date.now())
            this.canal?.postMessage('sessao-alterada');
        }),
      );
    });
  }

  private consumirTentativa(): TentativaEntrada | undefined {
    try {
      const armazenamento = this.janela?.sessionStorage;
      const valor = armazenamento?.getItem(CHAVE_ENTRADA);
      if (!valor) return;
      armazenamento?.removeItem(CHAVE_ENTRADA);
      const navegacao = this.janela?.performance.getEntriesByType?.('navigation')[0];
      if (navegacao && 'type' in navegacao && navegacao.type !== 'navigate') return;
      const tentativa: unknown = JSON.parse(valor);
      if (
        !tentativa ||
        typeof tentativa !== 'object' ||
        !('destino' in tentativa) ||
        !('expiraEm' in tentativa)
      )
        return;
      const { destino, expiraEm } = tentativa;
      if (
        (destino === 'nova-coleta' ||
          destino === 'minhas-coletas' ||
          destino === 'convites-recebidos') &&
        typeof expiraEm === 'number'
      ) {
        return { destino, expiraEm };
      }
    } catch {
      // Sem um início de entrada registrado nesta aba, não há retorno para sinalizar.
    }
    return undefined;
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
