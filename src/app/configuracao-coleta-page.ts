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
  filter,
  map,
  merge,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { Campo, Opcao, rotulosTiposCampo } from './definicao-formulario';
import { rotulosParticipacao } from './estado-participacao';
import { ConfiguracaoColeta, ListaContaService } from './lista-conta.service';
import { SessaoService } from './sessao.service';

type FalhaConsulta = 'sem-sessao' | 'indisponivel' | 'estado-incompativel' | 'erro';

type EstadoPagina =
  | { tipo: 'carregando' | FalhaConsulta }
  | { tipo: 'pronta'; configuracao: ConfiguracaoColeta; prazoFormatado: string | null };

const CARREGANDO: EstadoPagina = { tipo: 'carregando' };

const rotulosApresentacao: Record<NonNullable<Campo['apresentacao']>, string> = {
  BOTOES_RADIO: 'Botões de rádio',
  COMBOBOX: 'Combobox',
  CAIXAS_SELECAO: 'Caixas de seleção',
};
const rotulosDisponibilizacao: Record<NonNullable<Campo['disponibilizacao']>, string> = {
  IMEDIATA: 'Imediata',
  SOB_DEMANDA: 'Sob demanda',
};
const rotulosClassificacao: Record<Exclude<Opcao['classificacao'], 'COMUM'>, string> = {
  NAO_SEI: 'Não sei',
  NAO_SE_APLICA: 'Não se aplica',
};
const rotulosModalidade: Record<ConfiguracaoColeta['modalidade'], string> = {
  ANONIMA: 'Anônima',
  IDENTIFICADA: 'Identificada',
};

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

function formatarPrazo(prazo: string | null): string | null {
  if (!prazo) return null;
  const partes = /^(\d{4})-(\d{2})-(\d{2})T([\d:.]+)(Z|[+-][\d:]+)$/.exec(prazo);
  if (!partes) return prazo;
  const [, ano, mes, dia, hora, deslocamento] = partes;
  return `${dia}/${mes}/${ano} às ${hora} (UTC${deslocamento === 'Z' ? '' : deslocamento})`;
}

@Component({
  selector: 'app-configuracao-coleta-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './configuracao-coleta-page.html',
})
export class ConfiguracaoColetaPage {
  private readonly rota = inject(ActivatedRoute);
  private readonly sessao = inject(SessaoService);
  private readonly api = inject(ListaContaService);
  private readonly injector = inject(Injector);
  private readonly titulo = viewChild.required<ElementRef<HTMLHeadingElement>>('titulo');
  private readonly tentativa = new Subject<void>();

  protected readonly entradaUrl = this.sessao.entradaPara('minhas-coletas');
  protected readonly rotulosTiposCampo = rotulosTiposCampo;
  protected readonly rotulosParticipacao = rotulosParticipacao;
  protected readonly rotulosModalidade = rotulosModalidade;
  protected readonly rotulosApresentacao = rotulosApresentacao;
  protected readonly rotulosDisponibilizacao = rotulosDisponibilizacao;
  protected readonly rotulosClassificacao = rotulosClassificacao;
  protected readonly estado = toSignal(
    combineLatest([
      this.rota.paramMap.pipe(
        map((parametros) => parametros.get('coletaId')),
        filter((id) => id !== null),
        tap(() =>
          afterNextRender(() => this.titulo().nativeElement.focus(), { injector: this.injector }),
        ),
      ),
      merge(this.tentativa, this.sessao.revalidar).pipe(startWith(undefined)),
    ]).pipe(
      switchMap(([id]) =>
        this.api.consultarConfiguracao(id).pipe(
          map((configuracao): EstadoPagina => ({
            tipo: 'pronta',
            configuracao,
            prazoFormatado: formatarPrazo(configuracao.prazoParticipacao),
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
