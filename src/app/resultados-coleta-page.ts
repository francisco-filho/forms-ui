import { HttpErrorResponse } from '@angular/common/http';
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
import {
  Subject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  filter,
  map,
  merge,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { ListaContaService } from './lista-conta.service';
import { ResultadosColeta } from './resultados-coleta';
import { SessaoService } from './sessao.service';

type FalhaConsulta = 'sem-sessao' | 'indisponivel' | 'estado-incompativel' | 'erro';

type EstadoPagina =
  | { tipo: 'carregando' | FalhaConsulta }
  | { tipo: 'pronta'; conteudo: ReturnType<typeof prepararResultados> };

const CARREGANDO: EstadoPagina = { tipo: 'carregando' };

function classificarFalha(erro: unknown): FalhaConsulta {
  if (!(erro instanceof HttpErrorResponse)) return 'erro';
  switch (erro.status) {
    case 401:
      return 'sem-sessao';
    case 400:
    case 404:
      return 'indisponivel';
    case 409:
      return 'estado-incompativel';
    default:
      return 'erro';
  }
}

function prepararResultados(resultados: ResultadosColeta) {
  const respostas = resultados.modalidade === 'IDENTIFICADA' ? resultados.respostas : null;
  const perguntas =
    resultados.modalidade === 'IDENTIFICADA'
      ? resultados.perguntas
      : resultados.perguntas.map((pergunta) => ({
          ...pergunta,
          opcoes: pergunta.disponibilidade === 'DISPONIVEL' ? pergunta.opcoes : null,
        }));
  const formularios = new Set(
    [...perguntas, ...(respostas ?? [])].map(({ formularioId }) => formularioId),
  );
  const rotulos = new Map([...formularios].map((id, indice) => [id, `Formulário ${indice + 1}`]));
  const rotular = ({
    formularioId,
    tituloFormulario,
  }: {
    formularioId: string;
    tituloFormulario?: string;
  }) => tituloFormulario || rotulos.get(formularioId);

  return {
    respostas:
      respostas?.map((resposta) => ({ ...resposta, formulario: rotular(resposta) })) ?? null,
    perguntas: perguntas.map((pergunta) => ({ ...pergunta, formulario: rotular(pergunta) })),
  };
}

@Component({
  selector: 'app-resultados-coleta-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './resultados-coleta-page.html',
})
export class ResultadosColetaPage {
  private readonly rota = inject(ActivatedRoute);
  private readonly api = inject(ListaContaService);
  private readonly sessao = inject(SessaoService);
  private readonly injector = inject(Injector);
  private readonly titulo = viewChild.required<ElementRef<HTMLHeadingElement>>('titulo');
  private readonly tentativa = new Subject<void>();

  protected readonly entradaUrl = this.sessao.entradaPara('minhas-coletas');
  protected readonly estado = toSignal(
    combineLatest([
      this.rota.paramMap.pipe(
        map((parametros) => parametros.get('coletaId')),
        filter((id) => id !== null),
        distinctUntilChanged(),
        tap(() =>
          afterNextRender(() => this.titulo().nativeElement.focus(), { injector: this.injector }),
        ),
      ),
      merge(this.tentativa, this.sessao.revalidar).pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([id]) =>
        this.api.consultarResultadosEncerrados(id).pipe(
          map((resultados): EstadoPagina => ({
            tipo: 'pronta',
            conteudo: prepararResultados(resultados),
          })),
          catchError((erro: unknown) => of<EstadoPagina>({ tipo: classificarFalha(erro) })),
          startWith(CARREGANDO),
        ),
      ),
    ),
    { initialValue: CARREGANDO },
  );

  protected consultarNovamente(): void {
    this.tentativa.next();
  }
}
