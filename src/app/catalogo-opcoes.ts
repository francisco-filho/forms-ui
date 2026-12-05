import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ConfigService } from './config.service';

interface TipoOpcoesResumo {
  tipoOpcoesId: string;
  nome: string;
}

type EstadoCatalogo =
  | { status: 'inicial' | 'carregando' | 'falha' }
  | { status: 'carregado'; tipos: TipoOpcoesResumo[] };

@Injectable()
export class CatalogoOpcoes {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly estadoAtual = signal<EstadoCatalogo>({ status: 'inicial' });
  readonly estado = this.estadoAtual.asReadonly();

  carregar(): void {
    const { status } = this.estado();
    if (status === 'carregando' || status === 'carregado') return;

    this.estadoAtual.set({ status: 'carregando' });
    this.http
      .get<TipoOpcoesResumo[]>(this.config.apiUrl('/tipos-de-opcoes'), { cache: 'no-store' })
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
