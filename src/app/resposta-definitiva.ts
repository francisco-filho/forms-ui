import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, Observable, of, startWith, switchMap, throwError } from 'rxjs';
import {
  AcessoConvite,
  Campo,
  FormularioPublicado,
  FormularioService,
  ValorResposta,
} from './formulario.service';

interface Consulta {
  acesso: AcessoConvite;
  formulario: FormularioPublicado;
}

interface RespostaExibida {
  campo: Campo;
  texto?: string;
  opcoes?: string[];
  erroOpcoes?: boolean;
}

type Estado =
  | { tipo: 'carregando' | 'erro' }
  | { tipo: 'pronto'; campos: RespostaExibida[]; erroOpcoes: boolean };

@Component({
  selector: 'app-resposta-definitiva',
  templateUrl: './resposta-definitiva.html',
  styles: `
    .resposta-textual {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
  `,
})
export class RespostaDefinitivaView {
  readonly acesso = input.required<AcessoConvite>();
  readonly formulario = input.required<FormularioPublicado>();
  readonly acessoRecusado = output<{
    acesso: AcessoConvite;
    formularioId: string;
    erro: HttpErrorResponse;
  }>();

  private readonly api = inject(FormularioService);
  private readonly tentativa = signal(0);
  private readonly consulta = computed(() => ({
    acesso: this.acesso(),
    formulario: this.formulario(),
    tentativa: this.tentativa(),
  }));
  private readonly resultado = toSignal(
    toObservable(this.consulta).pipe(
      switchMap((consulta) =>
        this.carregar(consulta).pipe(
          startWith<Estado>({ tipo: 'carregando' }),
          map((estado) => ({ consulta, estado })),
        ),
      ),
    ),
  );
  protected readonly estado = computed<Estado>(() => {
    const resultado = this.resultado();
    return resultado?.consulta === this.consulta() ? resultado.estado : { tipo: 'carregando' };
  });

  protected tentarNovamente(): void {
    this.tentativa.update((numero) => numero + 1);
  }

  private carregar(consulta: Consulta): Observable<Estado> {
    const { acesso, formulario } = consulta;
    return this.api.consultarResposta(acesso, formulario.formularioId).pipe(
      switchMap(({ versaoId, respostas }) => {
        if (versaoId !== formulario.versaoId) return of<Estado>({ tipo: 'erro' });
        const porCampo = new Map(respostas.map((resposta) => [resposta.campoId, resposta]));
        const consultas = formulario.campos.map((campo) =>
          this.formatarCampo(consulta, campo, porCampo.get(campo.id)),
        );
        return (consultas.length ? forkJoin(consultas) : of([])).pipe(
          map((campos): Estado => ({
            tipo: 'pronto',
            campos,
            erroOpcoes: campos.some((item) => item.erroOpcoes),
          })),
        );
      }),
      catchError((erro: unknown) => {
        if (recusaDeAcesso(erro, acesso))
          this.acessoRecusado.emit({ acesso, formularioId: formulario.formularioId, erro });
        return of<Estado>({ tipo: 'erro' });
      }),
    );
  }

  private formatarCampo(
    consulta: Consulta,
    campo: Campo,
    resposta?: ValorResposta,
  ): Observable<RespostaExibida> {
    const ids = resposta?.opcaoIds;
    if (!ids?.length) return of({ campo, texto: resposta?.valor });
    const { acesso, formulario } = consulta;
    const opcoes$ =
      campo.disponibilizacao === 'SOB_DEMANDA'
        ? this.api.opcoes(acesso, formulario.formularioId, campo.id)
        : of(campo.opcoes ?? []);

    return opcoes$.pipe(
      map((opcoes) => {
        const rotulos = new Map(opcoes.map((opcao) => [opcao.id, opcao.rotulo]));
        return {
          campo,
          opcoes: ids.map((id) => rotulos.get(id) ?? 'Opção indisponível'),
          erroOpcoes: ids.some((id) => !rotulos.has(id)),
        };
      }),
      catchError((erro: unknown) =>
        recusaDeAcesso(erro, acesso) ? throwError(() => erro) : of({ campo, erroOpcoes: true }),
      ),
    );
  }
}

function recusaDeAcesso(erro: unknown, acesso: AcessoConvite): erro is HttpErrorResponse {
  return (
    acesso.tipo === 'sessao' &&
    erro instanceof HttpErrorResponse &&
    (erro.status === 401 || erro.status === 404)
  );
}
