import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ConfigService } from '../config.service';

export interface AcessoAdministracao {
  tipo: 'sessao';
  coletaId: string;
}

export type AcessoDistribuicao =
  AcessoAdministracao | { tipo: 'link'; coletaId: string; credencial: string };

const situacoesDistribuicao = ['EM_PREPARACAO', 'EM_ENVIO', 'ENVIO_ENCERRADO'] as const;
const situacoesEnvio = [
  'PENDENTE',
  'EM_DESPACHO',
  'ACEITO_SMTP',
  'FALHA_DEFINITIVA',
  'NAO_CONFIRMADO',
  'NAO_DESPACHADO',
] as const;

export interface Destinatario {
  email: string;
  situacaoEnvio: (typeof situacoesEnvio)[number];
}

const estadosParticipacao = ['EM_PREPARACAO', 'ABERTA', 'ENCERRADA'] as const;
const modalidades = ['ANONIMA', 'IDENTIFICADA'] as const;
export type Modalidade = (typeof modalidades)[number];

export interface Participacao {
  estado: (typeof estadosParticipacao)[number];
  prazo: string | null;
  modalidade: Modalidade;
}

export interface AcessoConsulta extends Destinatario {
  acessoId: string;
}

export interface Distribuicao {
  situacao: (typeof situacoesDistribuicao)[number];
  destinatarios: readonly Destinatario[];
  participacao?: Participacao;
}

@Injectable({ providedIn: 'root' })
export class DistribuicaoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  consultar(acesso: AcessoDistribuicao): Observable<Distribuicao> {
    return this.http
      .get<unknown>(this.url(acesso, 'distribuicao'), this.opcoes(acesso))
      .pipe(map((corpo) => lerDistribuicao(corpo, acesso.tipo === 'sessao')));
  }

  salvar(acesso: AcessoDistribuicao, destinatarios: readonly string[]): Observable<void> {
    return this.http
      .put<void>(
        this.url(acesso, 'destinatarios'),
        { destinatarios },
        {
          ...this.opcoes(acesso),
          observe: 'response',
        },
      )
      .pipe(
        map(({ status }) => {
          if (status !== 204) throw new Error('Salvamento não confirmado.');
        }),
      );
  }

  enviar(acesso: AcessoDistribuicao): Observable<Distribuicao> {
    return this.http
      .post<unknown>(this.url(acesso, 'envio'), null, {
        ...this.opcoes(acesso),
        observe: 'response',
      })
      .pipe(
        map(({ status, body }) => {
          const distribuicao = lerDistribuicao(body, acesso.tipo === 'sessao');
          if (status !== 200 || distribuicao.situacao === 'EM_PREPARACAO') {
            throw new Error('Tentativa de envio não confirmada.');
          }
          return distribuicao;
        }),
      );
  }

  salvarPrazo(acesso: AcessoAdministracao, prazoParticipacao: string | null): Observable<void> {
    return this.atualizar(acesso, 'prazo-participacao', { prazoParticipacao });
  }

  salvarModalidade(acesso: AcessoAdministracao, modalidade: Modalidade): Observable<void> {
    return this.atualizar(acesso, 'modalidade', { modalidade });
  }

  encerrar(acesso: AcessoAdministracao): Observable<void> {
    return this.atualizar(acesso, 'encerramento', null);
  }

  listarAcessos(acesso: AcessoAdministracao): Observable<AcessoConsulta[]> {
    return this.http
      .get<{ acessos: AcessoConsulta[] }>(this.url(acesso, 'acessos-consulta'), this.opcoes(acesso))
      .pipe(
        map(({ acessos }) =>
          acessos.map(({ acessoId, ...item }) => ({ acessoId, ...lerDestinatario(item) })),
        ),
      );
  }

  conceder(acesso: AcessoAdministracao, email: string): Observable<Destinatario['situacaoEnvio']> {
    return this.http
      .post<Omit<AcessoConsulta, 'email'>>(
        this.url(acesso, 'acessos-consulta'),
        { email },
        this.opcoes(acesso),
      )
      .pipe(
        map(({ situacaoEnvio }) => {
          if (!pertence(situacoesEnvio, situacaoEnvio)) throw new Error('Desfecho não confirmado.');
          return situacaoEnvio;
        }),
      );
  }

  revogar(acesso: AcessoAdministracao, acessoId: string): Observable<void> {
    return this.http
      .delete<void>(this.url(acesso, `acessos-consulta/${encodeURIComponent(acessoId)}`), {
        ...this.opcoes(acesso),
        observe: 'response',
      })
      .pipe(map(confirmarOperacao));
  }

  private atualizar(
    acesso: AcessoAdministracao,
    operacao: string,
    corpo: object | null,
  ): Observable<void> {
    return this.http
      .put<void>(this.url(acesso, operacao), corpo, { ...this.opcoes(acesso), observe: 'response' })
      .pipe(map(confirmarOperacao));
  }

  private url(acesso: AcessoDistribuicao, operacao: string): string {
    const base = `/coletas/${encodeURIComponent(acesso.coletaId)}`;
    return acesso.tipo === 'sessao'
      ? this.config.apiUrlMesmaOrigem(`${base}/administracao/${operacao}`)
      : this.config.apiUrl(`${base}/${operacao}`);
  }

  private opcoes(acesso: AcessoDistribuicao) {
    return acesso.tipo === 'sessao'
      ? ({ cache: 'no-store' } as const)
      : ({ headers: { Authorization: `Bearer ${acesso.credencial}` }, cache: 'no-store' } as const);
  }
}

function confirmarOperacao({ status }: { status: number }): void {
  if (status !== 204) throw new Error('Operação não confirmada.');
}

function lerDistribuicao(corpo: unknown, porSessao: boolean): Distribuicao {
  if (
    !corpo ||
    typeof corpo !== 'object' ||
    !('situacao' in corpo) ||
    !pertence(situacoesDistribuicao, corpo.situacao) ||
    !('destinatarios' in corpo) ||
    !Array.isArray(corpo.destinatarios)
  ) {
    throw new Error('Distribuição não confirmada.');
  }

  const itens: unknown[] = corpo.destinatarios;
  const distribuicao: Distribuicao = {
    situacao: corpo.situacao,
    destinatarios: itens.map(lerDestinatario),
  };
  if (!porSessao) return distribuicao;
  if (
    !('estadoParticipacao' in corpo) ||
    !pertence(estadosParticipacao, corpo.estadoParticipacao) ||
    !('prazoParticipacao' in corpo) ||
    (corpo.prazoParticipacao !== null && typeof corpo.prazoParticipacao !== 'string') ||
    !('modalidade' in corpo) ||
    !pertence(modalidades, corpo.modalidade)
  )
    throw new Error('Estado de participação não confirmado.');
  return {
    ...distribuicao,
    participacao: {
      estado: corpo.estadoParticipacao,
      prazo: corpo.prazoParticipacao,
      modalidade: corpo.modalidade,
    },
  };
}

function lerDestinatario(item: unknown): Destinatario {
  if (
    !item ||
    typeof item !== 'object' ||
    !('email' in item) ||
    typeof item.email !== 'string' ||
    !('situacaoEnvio' in item) ||
    !pertence(situacoesEnvio, item.situacaoEnvio)
  ) {
    throw new Error('Destinatário não confirmado.');
  }
  return { email: item.email, situacaoEnvio: item.situacaoEnvio };
}

function pertence<T extends string>(opcoes: readonly T[], valor: unknown): valor is T {
  return opcoes.some((opcao) => opcao === valor);
}
