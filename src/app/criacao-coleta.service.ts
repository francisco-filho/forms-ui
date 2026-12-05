import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';
import { DefinicaoColeta } from './definicao-coleta';

@Injectable({ providedIn: 'root' })
export class CriacaoColetaService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  criar(definicao: DefinicaoColeta): Observable<HttpResponse<unknown>> {
    return this.http.post<unknown>(this.config.apiUrl('/coletas'), definicao, {
      observe: 'response',
      cache: 'no-store',
    });
  }
}

export function linkPrivadoConfirmado({ status, body }: HttpResponse<unknown>): string {
  if (status !== 201 || !body || typeof body !== 'object' || !('linkPrivado' in body)) return '';
  const { linkPrivado } = body;
  if (typeof linkPrivado !== 'string') return '';
  try {
    const url = new URL(linkPrivado);
    return url.protocol === 'https:' && url.hash.slice(1).trim() ? linkPrivado : '';
  } catch {
    return '';
  }
}
