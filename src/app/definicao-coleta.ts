import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { Campo, Opcao } from './formulario.service';

type TipoTexto = Extract<Campo['tipo'], 'TEXTO_CURTO' | 'TEXTO_AMPLO'>;
type Apresentacao = NonNullable<Campo['apresentacao']>;
type Declaracao = Exclude<Opcao['classificacao'], 'COMUM'>;

type OrigemOpcoes =
  | {
      opcoes: string[];
      classificacoesOpcoes?: { indice: number; classificacao: Declaracao }[];
      tipoOpcoesId?: never;
    }
  | { tipoOpcoesId: string; opcoes?: never; classificacoesOpcoes?: never };

type DefinicaoCampo = { rotulo: string; obrigatorio: boolean } & (
  | { tipo: TipoTexto }
  | ({ tipo: 'SELECAO_UNICA'; apresentacao: 'BOTOES_RADIO' | 'COMBOBOX' } & OrigemOpcoes)
  | ({
      tipo: 'SELECAO_MULTIPLA';
      apresentacao: 'CAIXAS_SELECAO' | 'COMBOBOX';
      minimoSelecoes?: number;
      maximoSelecoes?: number;
    } & OrigemOpcoes)
);

export interface DefinicaoColeta {
  finalidade: string;
  formularios: { titulo?: string; descricao?: string; campos: DefinicaoCampo[] }[];
}

function controle<T>(valor: T): FormControl<T> {
  return new FormControl(valor, { nonNullable: true });
}

export function criarOpcao() {
  return new FormGroup({
    rotulo: controle(''),
    classificacao: controle<Opcao['classificacao']>('COMUM'),
  });
}

export function criarPergunta(id: string) {
  return new FormGroup({
    id: controle(id),
    rotulo: controle(''),
    tipo: controle<Campo['tipo']>('TEXTO_CURTO'),
    obrigatorio: controle(true),
    apresentacao: controle<Apresentacao>('BOTOES_RADIO'),
    opcoes: new FormArray([criarOpcao()]),
    origemOpcoes: controle<'LOCAL' | 'CATALOGO'>('LOCAL'),
    tipoOpcoesId: controle(''),
    minimoSelecoes: new FormControl<number | null>(null),
    maximoSelecoes: new FormControl<number | null>(null),
  });
}

export function criarFormulario(id: string) {
  return new FormGroup({
    id: controle(id),
    titulo: controle(''),
    descricao: controle(''),
    campos: new FormArray<PerguntaForm>([]),
  });
}

export function criarRascunho() {
  return new FormGroup({
    finalidade: controle(''),
    formularios: new FormArray<FormularioForm>([]),
  });
}

export type PerguntaForm = ReturnType<typeof criarPergunta>;
export type FormularioForm = ReturnType<typeof criarFormulario>;
export type RascunhoColeta = ReturnType<typeof criarRascunho>;

export type RascunhoEmMemoria = ReturnType<RascunhoColeta['getRawValue']>;

export function montarDefinicao({ finalidade, formularios }: RascunhoEmMemoria): DefinicaoColeta {
  return {
    finalidade,
    formularios: formularios.map(({ titulo, descricao, campos }) => ({
      ...(titulo.trim() ? { titulo } : {}),
      ...(descricao.trim() ? { descricao } : {}),
      campos: campos.map(montarCampo),
    })),
  };
}

export function ehSelecao(tipo: Campo['tipo']): boolean {
  return tipo === 'SELECAO_UNICA' || tipo === 'SELECAO_MULTIPLA';
}

function montarCampo(campo: ReturnType<PerguntaForm['getRawValue']>): DefinicaoCampo {
  const { tipo, rotulo, obrigatorio, apresentacao, minimoSelecoes, maximoSelecoes } = campo;
  const base = { rotulo, obrigatorio };
  if (tipo === 'TEXTO_CURTO' || tipo === 'TEXTO_AMPLO') return { ...base, tipo };

  const origem: OrigemOpcoes =
    campo.origemOpcoes === 'CATALOGO'
      ? { tipoOpcoesId: campo.tipoOpcoesId }
      : montarOpcoesLocais(campo.opcoes);
  if (tipo === 'SELECAO_UNICA') {
    return {
      ...base,
      tipo,
      apresentacao: apresentacao === 'COMBOBOX' ? 'COMBOBOX' : 'BOTOES_RADIO',
      ...origem,
    };
  }
  return {
    ...base,
    tipo,
    apresentacao: apresentacao === 'COMBOBOX' ? 'COMBOBOX' : 'CAIXAS_SELECAO',
    ...origem,
    ...(minimoSelecoes !== null ? { minimoSelecoes } : {}),
    ...(maximoSelecoes !== null ? { maximoSelecoes } : {}),
  };
}

function montarOpcoesLocais(
  opcoes: ReturnType<PerguntaForm['getRawValue']>['opcoes'],
): OrigemOpcoes {
  const classificacoesOpcoes = opcoes.flatMap(({ classificacao }, indice) =>
    classificacao === 'COMUM' ? [] : [{ indice, classificacao }],
  );
  return {
    opcoes: opcoes.map(({ rotulo }) => rotulo),
    ...(classificacoesOpcoes.length ? { classificacoesOpcoes } : {}),
  };
}
