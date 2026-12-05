import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { TipoOpcoesResumo, TiposOpcoesService } from './tipos-opcoes/tipos-opcoes.service';

type ReferenciaPublica = Pick<TipoOpcoesResumo, 'tipoOpcoesId' | 'nome'>;

type EstadoCatalogo =
  | { status: 'inicial' | 'carregando' | 'falha' }
  | { status: 'carregado'; tipos: ReferenciaPublica[] };

@Injectable()
export class CatalogoOpcoes {
  private readonly api = inject(TiposOpcoesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly estadoAtual = signal<EstadoCatalogo>({ status: 'inicial' });
  readonly estado = this.estadoAtual.asReadonly();

  carregar(): void {
    const { status } = this.estado();
    if (status === 'carregando' || status === 'carregado') return;

    this.estadoAtual.set({ status: 'carregando' });
    this.api
      .listar()
      .pipe(
        map((resumos) => resumos.map(({ tipoOpcoesId, nome }) => ({ tipoOpcoesId, nome }))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (tipos) => this.estadoAtual.set({ status: 'carregado', tipos }),
        error: () => this.estadoAtual.set({ status: 'falha' }),
      });
  }
}
