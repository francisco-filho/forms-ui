import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';
import { Campo } from './definicao-formulario';
import { EstadoParticipacao } from './estado-participacao';
import { ResultadosColeta } from './resultados-coleta';

export interface ColetaDaConta {
  coletaId: string;
  finalidade: string;
  estadoParticipacao: EstadoParticipacao;
}

export interface ConfiguracaoColeta {
  finalidade: string;
  estadoParticipacao: Exclude<EstadoParticipacao, 'ENCERRADA'>;
  modalidade: 'ANONIMA' | 'IDENTIFICADA';
  prazoParticipacao: string | null;
  formularios: {
    formularioId: string;
    versaoId: string;
    titulo?: string;
    descricao?: string;
    campos: Campo[];
  }[];
  destinatarios: string[];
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

  consultarConfiguracao(coletaId: string): Observable<ConfiguracaoColeta> {
    return this.http.get<ConfiguracaoColeta>(
      this.config.apiUrlMesmaOrigem(`/coletas/${encodeURIComponent(coletaId)}/configuracao`),
      { cache: 'no-store' },
    );
  }

  consultarResultadosEncerrados(coletaId: string): Observable<ResultadosColeta> {
    return this.http.get<ResultadosColeta>(
      this.config.apiUrlMesmaOrigem(
        `/coletas/${encodeURIComponent(coletaId)}/resultados-encerrados`,
      ),
      { cache: 'no-store' },
    );
  }

  listarConvites(): Observable<ConviteRecebido[]> {
    return this.http.get<ConviteRecebido[]>(this.config.apiUrlMesmaOrigem('/convites-recebidos'), {
      cache: 'no-store',
    });
  }
}
