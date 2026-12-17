import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Subject,
  catchError,
  combineLatest,
  map,
  merge,
  Observable,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { ListaContaService } from './lista-conta.service';
import { DestinoEntrada, SessaoService } from './sessao.service';

interface ItemLista {
  id: string;
  finalidade: string;
  rota: string[];
}

type EstadoLista =
  | { tipo: 'carregando' | 'erro' }
  | { tipo: 'sem-sessao'; entradaNaoConcluida: boolean }
  | { tipo: 'pronta'; itens: ItemLista[] };

const CARREGANDO: EstadoLista = { tipo: 'carregando' };

@Component({
  selector: 'app-lista-conta',
  imports: [RouterLink],
  templateUrl: './lista-conta.html',
})
export class ListaConta {
  private readonly rota = inject(ActivatedRoute);
  private readonly sessao = inject(SessaoService);
  private readonly api = inject(ListaContaService);
  private readonly entradaInicial = !inject(Router).navigated;
  private readonly tentativa = new Subject<void>();
  private readonly minhasColetas = this.rota.snapshot.routeConfig?.path === 'minhas-coletas';
  private readonly destino: DestinoEntrada = this.minhasColetas
    ? 'minhas-coletas'
    : 'convites-recebidos';

  protected readonly titulo = this.minhasColetas ? 'Minhas Coletas' : 'Convites recebidos';
  protected readonly acao = this.minhasColetas ? 'Administrar' : 'Abrir Formulários';
  protected readonly vazio = this.minhasColetas
    ? 'Nenhuma Coleta encontrada.'
    : 'Nenhum convite disponível para esta sessão.';
  protected readonly entradaUrl = this.sessao.entradaPara(this.destino);
  protected readonly estado = toSignal(
    combineLatest([
      this.rota.queryParamMap,
      merge(
        this.tentativa.pipe(map(() => true)),
        this.sessao.revalidar.pipe(map(() => false)),
      ).pipe(startWith(true)),
    ]).pipe(
      switchMap(([parametros, verificarEntrada]) =>
        this.carregar(parametros.get('entrada') === 'nao-concluida', verificarEntrada),
      ),
    ),
    { initialValue: CARREGANDO },
  );

  protected consultarNovamente(): void {
    this.tentativa.next();
  }

  private carregar(
    entradaNaoConcluida: boolean,
    verificarEntrada: boolean,
  ): Observable<EstadoLista> {
    const semSessao: EstadoLista = { tipo: 'sem-sessao', entradaNaoConcluida };
    const sessao =
      this.entradaInicial && verificarEntrada && !entradaNaoConcluida
        ? this.sessao.consultarEntrada()
        : this.sessao.consultar();
    return sessao.pipe(
      switchMap((autenticada) =>
        autenticada
          ? this.consultarLista().pipe(map((itens): EstadoLista => ({ tipo: 'pronta', itens })))
          : of(semSessao),
      ),
      catchError((erro: unknown) =>
        of<EstadoLista>(
          erro instanceof HttpErrorResponse && erro.status === 401 ? semSessao : { tipo: 'erro' },
        ),
      ),
      startWith(CARREGANDO),
    );
  }

  private consultarLista(): Observable<ItemLista[]> {
    if (this.minhasColetas) {
      return this.api.listarColetas().pipe(
        map((itens) =>
          itens.map(({ coletaId, finalidade }) => ({
            id: coletaId,
            finalidade,
            rota: ['/minhas-coletas', coletaId, 'administracao'],
          })),
        ),
      );
    }
    return this.api.listarConvites().pipe(
      map((itens) =>
        itens.map(({ conviteId, finalidade }) => ({
          id: conviteId,
          finalidade,
          rota: ['/convites-recebidos', conviteId],
        })),
      ),
    );
  }
}
