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
    return this.http.post<unknown>(this.config.apiUrlMesmaOrigem('/coletas'), definicao, {
      observe: 'response',
      cache: 'no-store',
    });
  }
}
