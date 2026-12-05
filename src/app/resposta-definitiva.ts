import { Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, Observable, of, startWith, switchMap } from 'rxjs';
import { Campo, FormularioPublicado, FormularioService, ValorResposta } from './formulario.service';

interface Consulta {
  coletaId: string;
  formulario: FormularioPublicado;
  credencial: string;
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
  styles: `.resposta-textual { white-space: pre-wrap; overflow-wrap: anywhere; }`,
})
export class RespostaDefinitivaView {
  readonly coletaId = input.required<string>();
  readonly formulario = input.required<FormularioPublicado>();
  readonly credencial = input.required<string>();

  private readonly api = inject(FormularioService);
  private readonly tentativa = signal(0);
  private readonly consulta = computed(() => ({
    coletaId: this.coletaId(),
    formulario: this.formulario(),
    credencial: this.credencial(),
    tentativa: this.tentativa(),
  }));
  private readonly resultado = toSignal(
    toObservable(this.consulta).pipe(
      switchMap((consulta) => this.carregar(consulta).pipe(
        startWith<Estado>({ tipo: 'carregando' }),
        map((estado) => ({ consulta, estado })),
      )),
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
    const { coletaId, formulario, credencial } = consulta;
    return this.api.consultarResposta(coletaId, formulario.formularioId, credencial).pipe(
      switchMap(({ versaoId, respostas }) => {
        if (versaoId !== formulario.versaoId) return of<Estado>({ tipo: 'erro' });
        const porCampo = new Map(respostas.map((resposta) => [resposta.campoId, resposta]));
        const consultas = formulario.campos.map((campo) => this.formatarCampo(consulta, campo, porCampo.get(campo.id)));
        return (consultas.length ? forkJoin(consultas) : of([])).pipe(
          map((campos): Estado => ({ tipo: 'pronto', campos, erroOpcoes: campos.some((item) => item.erroOpcoes) })),
        );
      }),
      catchError(() => of<Estado>({ tipo: 'erro' })),
    );
  }

  private formatarCampo(consulta: Consulta, campo: Campo, resposta?: ValorResposta): Observable<RespostaExibida> {
    const ids = resposta?.opcaoIds;
    if (!ids?.length) return of({ campo, texto: resposta?.valor });
    const { coletaId, formulario, credencial } = consulta;
    const opcoes$ = campo.disponibilizacao === 'SOB_DEMANDA'
      ? this.api.opcoes(coletaId, formulario.formularioId, campo.id, credencial)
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
      catchError(() => of({ campo, erroOpcoes: true })),
    );
  }
}
