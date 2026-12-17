import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';
import { EstadoParticipacao } from './estado-participacao';

export interface ColetaDaConta {
  coletaId: string;
  finalidade: string;
  estadoParticipacao: EstadoParticipacao;
}

export interface ConviteRecebido {
  conviteId: string;
  finalidade: string;
}

@Injectable({ providedIn: 'root' })
export class ListaContaService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  listarColetas(): Observable<ColetaDaConta[]> {
    return this.http.get<ColetaDaConta[]>(this.config.apiUrlMesmaOrigem('/coletas'), {
      cache: 'no-store',
    });
  }

  listarConvites(): Observable<ConviteRecebido[]> {
    return this.http.get<ConviteRecebido[]>(this.config.apiUrlMesmaOrigem('/convites-recebidos'), {
      cache: 'no-store',
    });
  }
}
