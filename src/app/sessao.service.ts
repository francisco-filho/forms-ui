import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ConfigService } from './config.service';

export type DestinoEntrada = 'minhas-coletas' | 'convites-recebidos';

@Injectable({ providedIn: 'root' })
export class SessaoService {
  private readonly http = inject(HttpClient);
  private readonly url = inject(ConfigService).apiUrlMesmaOrigem('/sessao');
  readonly entradaUrl = `${this.url}/entrar`;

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

  sair(): Observable<boolean> {
    return this.http
      .post<unknown>(`${this.url}/sair`, null, {
        observe: 'response',
        cache: 'no-store',
      })
      .pipe(map(({ status }) => status === 204));
  }
}
