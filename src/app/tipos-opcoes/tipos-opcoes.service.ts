import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { ConfigService } from '../config.service';

export const modosDeOpcoes = {
  IMEDIATA: 'Imediata',
  SOB_DEMANDA: 'Sob demanda',
};

export const classificacoesDeOpcoes = {
  COMUM: 'Comum',
  NAO_SEI: 'Não sei',
  NAO_SE_APLICA: 'Não se aplica',
};

type Disponibilizacao = keyof typeof modosDeOpcoes;
type Classificacao = keyof typeof classificacoesDeOpcoes;

type OpcaoProposta = { id?: string; rotulo: string; classificacao: Classificacao };

export interface DefinicaoTipoOpcoes {
  nome: string;
  disponibilizacao: Disponibilizacao;
  opcoes: OpcaoProposta[];
}

export interface TipoOpcoesResumo {
  tipoOpcoesId: string;
  versaoId: string;
  nome: string;
  disponibilizacao: Disponibilizacao;
}

export interface TipoOpcoesDetalhe extends TipoOpcoesResumo {
  opcoes: (OpcaoProposta & { id: string })[];
}

@Injectable({ providedIn: 'root' })
export class TiposOpcoesService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  listar() {
    return this.http.get<TipoOpcoesResumo[]>(this.url(), { cache: 'no-store' }).pipe(
      map((resumos) =>
        resumos.map(({ tipoOpcoesId, versaoId, nome, disponibilizacao }) => ({
          tipoOpcoesId,
          versaoId,
          nome,
          disponibilizacao,
        })),
      ),
    );
  }

  consultar(id: string) {
    return this.http.get<TipoOpcoesDetalhe>(this.url(id), { cache: 'no-store' });
  }

  cadastrar(definicao: DefinicaoTipoOpcoes) {
    return this.http.post<unknown>(this.url(), definicao, {
      observe: 'response',
      cache: 'no-store',
    });
  }

  alterar(id: string, credencial: string, definicao: DefinicaoTipoOpcoes) {
    return this.http.put<TipoOpcoesDetalhe>(this.url(id), definicao, {
      observe: 'response',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${credencial}` },
    });
  }

  private url(id?: string): string {
    return this.config.apiUrl(
      id === undefined ? '/tipos-de-opcoes' : `/tipos-de-opcoes/${encodeURIComponent(id)}`,
    );
  }
}
