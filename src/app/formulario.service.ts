import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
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

export interface RascunhoFormulario extends RespostaDefinitiva {
  editavel: boolean;
}

export interface ProgressoParticipacao {
  formularioConcluido: boolean;
  participacaoCompleta: boolean;
}

export type AcessoConvite =
  { tipo: 'link'; id: string; credencial: string } | { tipo: 'sessao'; id: string };

@Injectable({ providedIn: 'root' })
export class FormularioService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  consultar(acesso: AcessoConvite): Observable<DefinicaoConvite> {
    return this.http.get<DefinicaoConvite>(this.url(acesso), this.opcoesHttp(acesso));
  }

  opcoes(acesso: AcessoConvite, formularioId: string, campoId: string): Observable<Opcao[]> {
    return this.http.get<Opcao[]>(
      this.url(acesso, formularioId, `/campos/${encodeURIComponent(campoId)}/opcoes`),
      this.opcoesHttp(acesso),
    );
  }

  consultarResposta(acesso: AcessoConvite, formularioId: string): Observable<RespostaDefinitiva> {
    return this.http.get<RespostaDefinitiva>(
      this.url(acesso, formularioId, '/resposta'),
      this.opcoesHttp(acesso),
    );
  }

  consultarRascunho(acesso: AcessoConvite, formularioId: string): Observable<RascunhoFormulario> {
    return this.http.get<RascunhoFormulario>(
      this.url(acesso, formularioId, '/rascunho'),
      this.opcoesHttp(acesso),
    );
  }

  salvarRascunho(
    acesso: AcessoConvite,
    formularioId: string,
    versaoId: string,
    respostas: ValorResposta[],
  ): Observable<void> {
    return this.http
      .put<void>(
        this.url(acesso, formularioId, '/rascunho'),
        { versaoId, respostas },
        {
          ...this.opcoesHttp(acesso),
          observe: 'response',
        },
      )
      .pipe(
        map(({ status }) => {
          if (status !== 204) throw new Error('Rascunho não confirmado.');
        }),
      );
  }

  submeter(
    acesso: AcessoConvite,
    formularioId: string,
    versaoId: string,
    respostas: ValorResposta[],
  ): Observable<ProgressoParticipacao> {
    return this.http
      .post<ProgressoParticipacao>(
        this.url(acesso, formularioId, '/respostas'),
        { versaoId, respostas },
        {
          ...this.opcoesHttp(acesso),
          observe: 'response',
        },
      )
      .pipe(
        map(({ status, body }) => {
          if (
            status !== 201 ||
            body?.formularioConcluido !== true ||
            typeof body.participacaoCompleta !== 'boolean'
          ) {
            throw new Error('Submissão não confirmada.');
          }
          return body;
        }),
      );
  }

  private url(acesso: AcessoConvite, formularioId?: string, sufixo = ''): string {
    const id = encodeURIComponent(acesso.id);
    const caminho = `/formularios${formularioId ? '/' + encodeURIComponent(formularioId) : ''}${sufixo}`;
    return acesso.tipo === 'sessao'
      ? this.config.apiUrlMesmaOrigem(`/convites-recebidos/${id}${caminho}`)
      : this.config.apiUrl(`/coletas/${id}${caminho}`);
  }

  private opcoesHttp(acesso: AcessoConvite) {
    return acesso.tipo === 'sessao'
      ? ({ cache: 'no-store' } as const)
      : ({ headers: { Authorization: `Bearer ${acesso.credencial}` }, cache: 'no-store' } as const);
  }
}

export function mensagemErroConvite(error: unknown): string {
  if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500)) {
    return 'Não foi possível carregar o convite. Tente novamente mais tarde.';
  }
  return 'Este convite não está disponível. Verifique o endereço ou solicite um novo convite.';
}
