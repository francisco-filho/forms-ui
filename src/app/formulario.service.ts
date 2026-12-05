import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';

export interface Opcao {
  id: string;
  rotulo: string;
  classificacao: 'COMUM' | 'NAO_SEI' | 'NAO_SE_APLICA';
}

export interface Campo {
  id: string;
  rotulo: string;
  tipo: 'TEXTO_CURTO' | 'TEXTO_AMPLO' | 'SELECAO_UNICA' | 'SELECAO_MULTIPLA';
  obrigatorio: boolean;
  ordem: number;
  apresentacao?: 'BOTOES_RADIO' | 'COMBOBOX' | 'CAIXAS_SELECAO';
  disponibilizacao?: 'IMEDIATA' | 'SOB_DEMANDA';
  opcoes?: Opcao[];
  minimoSelecoes?: number;
  maximoSelecoes?: number;
}

export interface FormularioPublicado {
  formularioId: string;
  versaoId: string;
  titulo?: string;
  descricao?: string;
  campos: Campo[];
  formularioConcluido: boolean;
}

export interface DefinicaoConvite {
  coletaId: string;
  finalidade: string;
  formularios: FormularioPublicado[];
  participacaoCompleta: boolean;
  estadoParticipacao: 'EM_PREPARACAO' | 'ABERTA' | 'ENCERRADA';
  prazoParticipacao: string | null;
  modalidade: 'ANONIMA' | 'IDENTIFICADA';
}

export interface ValorResposta {
  campoId: string;
  valor?: string;
  opcaoIds?: string[];
}

export interface RespostaDefinitiva {
  versaoId: string;
  respostas: ValorResposta[];
}

@Injectable({ providedIn: 'root' })
export class FormularioService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  consultar(coletaId: string, credencial: string): Observable<DefinicaoConvite> {
    return this.http.get<DefinicaoConvite>(this.config.apiUrl(`/coletas/${encodeURIComponent(coletaId)}/formularios`), {
      headers: this.cabecalho(credencial),
      cache: 'no-store',
    });
  }

  opcoes(coletaId: string, formularioId: string, campoId: string, credencial: string): Observable<Opcao[]> {
    return this.http.get<Opcao[]>(
      this.config.apiUrl(`/coletas/${encodeURIComponent(coletaId)}/formularios/${encodeURIComponent(formularioId)}/campos/${encodeURIComponent(campoId)}/opcoes`),
      { headers: this.cabecalho(credencial), cache: 'no-store' },
    );
  }

  consultarResposta(coletaId: string, formularioId: string, credencial: string): Observable<RespostaDefinitiva> {
    return this.http.get<RespostaDefinitiva>(
      this.config.apiUrl(`/coletas/${encodeURIComponent(coletaId)}/formularios/${encodeURIComponent(formularioId)}/resposta`),
      { headers: this.cabecalho(credencial), cache: 'no-store' },
    );
  }

  submeter(coletaId: string, formularioId: string, credencial: string, versaoId: string, respostas: ValorResposta[]) {
    return this.http.post<{ formularioConcluido: boolean; participacaoCompleta: boolean }>(
      this.config.apiUrl(`/coletas/${encodeURIComponent(coletaId)}/formularios/${encodeURIComponent(formularioId)}/respostas`),
      { versaoId, respostas },
      { headers: this.cabecalho(credencial), cache: 'no-store' },
    );
  }

  private cabecalho(credencial: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${credencial}` });
  }
}

export function mensagemErroConvite(error: unknown): string {
  if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500)) {
    return 'Não foi possível carregar o convite. Tente novamente mais tarde.';
  }
  return 'Este convite não está disponível. Verifique o endereço ou solicite um novo convite.';
}
