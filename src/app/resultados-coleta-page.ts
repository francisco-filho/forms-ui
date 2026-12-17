import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, filter, map, of, startWith, switchMap, tap } from 'rxjs';
import { ListaContaService } from './lista-conta.service';
import { ResultadosColeta } from './resultados-coleta';

type EstadoPagina =
  { tipo: 'carregando' | 'erro' } | { tipo: 'pronta'; resultados: ResultadosColeta };

const CARREGANDO: EstadoPagina = { tipo: 'carregando' };

@Component({
  selector: 'app-resultados-coleta-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './resultados-coleta-page.html',
})
export class ResultadosColetaPage {
  private readonly rota = inject(ActivatedRoute);
  private readonly api = inject(ListaContaService);
  private readonly injector = inject(Injector);
  private readonly titulo = viewChild.required<ElementRef<HTMLHeadingElement>>('titulo');

  protected readonly estado = toSignal(
    this.rota.paramMap.pipe(
      map((parametros) => parametros.get('coletaId')),
      filter((id) => id !== null),
      distinctUntilChanged(),
      tap(() =>
        afterNextRender(() => this.titulo().nativeElement.focus(), { injector: this.injector }),
      ),
      switchMap((id) =>
        this.api.consultarResultadosEncerrados(id).pipe(
          map((resultados): EstadoPagina => ({ tipo: 'pronta', resultados })),
          catchError(() => of<EstadoPagina>({ tipo: 'erro' })),
          startWith(CARREGANDO),
        ),
      ),
    ),
    { initialValue: CARREGANDO },
  );
}
