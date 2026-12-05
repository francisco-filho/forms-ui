import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ConfigService } from '../config.service';

export interface AcessoDistribuicao {
  coletaId: string;
  credencial: string;
}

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

export interface Distribuicao {
  situacao: (typeof situacoesDistribuicao)[number];
  destinatarios: readonly Destinatario[];
}

@Injectable({ providedIn: 'root' })
export class DistribuicaoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  consultar(acesso: AcessoDistribuicao): Observable<Distribuicao> {
    return this.http
      .get<unknown>(this.url(acesso, 'distribuicao'), this.opcoes(acesso))
      .pipe(map(lerDistribuicao));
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
          const distribuicao = lerDistribuicao(body);
          if (status !== 200 || distribuicao.situacao === 'EM_PREPARACAO') {
            throw new Error('Tentativa de envio não confirmada.');
          }
          return distribuicao;
        }),
      );
  }

  private url({ coletaId }: AcessoDistribuicao, operacao: string): string {
    return this.config.apiUrl(`/coletas/${encodeURIComponent(coletaId)}/${operacao}`);
  }

  private opcoes({ credencial }: AcessoDistribuicao) {
    return { headers: { Authorization: `Bearer ${credencial}` }, cache: 'no-store' } as const;
  }
}

function lerDistribuicao(corpo: unknown): Distribuicao {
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
  return { situacao: corpo.situacao, destinatarios: itens.map(lerDestinatario) };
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
