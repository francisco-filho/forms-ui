import { RascunhoEmMemoria, ehSelecao } from './definicao-coleta';

export interface PendenciaColeta {
  mensagem: string;
  formularioId?: string;
  perguntaId?: string;
}

export function validarColeta({ finalidade, formularios }: RascunhoEmMemoria): PendenciaColeta[] {
  const pendencias: PendenciaColeta[] = [];
  if (!finalidade.trim()) pendencias.push({ mensagem: 'Informe a finalidade da Coleta.' });
  if (!formularios.length) pendencias.push({ mensagem: 'Adicione pelo menos um formulário.' });
  for (const formulario of formularios) {
    if (!formulario.campos.length) {
      pendencias.push({
        formularioId: formulario.id,
        mensagem: 'Adicione pelo menos uma pergunta a este formulário.',
      });
    }
    for (const campo of formulario.campos) {
      const indicar = (mensagem: string) =>
        pendencias.push({ formularioId: formulario.id, perguntaId: campo.id, mensagem });
      if (!campo.rotulo.trim()) indicar('Informe o enunciado.');
      if (!ehSelecao(campo.tipo)) continue;

      const usaCatalogo = campo.origemOpcoes === 'CATALOGO';
      if (usaCatalogo) {
        if (!campo.tipoOpcoesId) indicar('Selecione um Tipo de Opções do catálogo.');
      } else {
        if (!campo.opcoes.length || campo.opcoes.some((opcao) => !opcao.rotulo.trim())) {
          indicar('Informe pelo menos uma opção local e preencha todos os rótulos.');
        }
        const declaracoes = campo.opcoes
          .filter((opcao) => opcao.classificacao !== 'COMUM')
          .map((opcao) => opcao.classificacao);
        if (new Set(declaracoes).size !== declaracoes.length)
          indicar('Use no máximo uma opção de cada declaração.');
      }
      if (campo.tipo === 'SELECAO_MULTIPLA') {
        const limite = usaCatalogo ? 2_147_483_647 : campo.opcoes.length;
        if (!limitesValidos(campo.minimoSelecoes, campo.maximoSelecoes, limite)) {
          indicar(
            'Os limites devem ser inteiros positivos, não exceder o total de opções e ter mínimo menor ou igual ao máximo.',
          );
        }
      }
    }
  }
  return pendencias;
}

function limitesValidos(minimo: number | null, maximo: number | null, limite: number): boolean {
  const permitido = (valor: number | null) =>
    valor === null || (Number.isInteger(valor) && valor >= 1 && valor <= limite);
  return (
    permitido(minimo) &&
    permitido(maximo) &&
    (minimo === null || maximo === null || minimo <= maximo)
  );
}

export function mapearPendenciasApi(
  corpo: unknown,
  rascunhoEnviado: RascunhoEmMemoria,
): PendenciaColeta[] {
  if (
    !corpo ||
    typeof corpo !== 'object' ||
    !('pendencias' in corpo) ||
    !Array.isArray(corpo.pendencias)
  )
    return [];
  const caminhos: unknown[] = corpo.pendencias;
  return [...new Set(caminhos)].flatMap((caminho) => {
    if (typeof caminho !== 'string') return [];
    if (caminho === 'finalidade') return [{ mensagem: 'Revise a finalidade da Coleta.' }];
    if (caminho === 'formularios') return [{ mensagem: 'Revise a lista de formulários.' }];

    const posicao = /^formularios\[(\d+)\](?:\.campos\[(\d+)\])?(?:\.(.+))?$/.exec(caminho);
    if (!posicao) return [];
    const [, indiceFormulario, indicePergunta, propriedade] = posicao;
    const formulario = rascunhoEnviado.formularios[Number(indiceFormulario)];
    if (!formulario) return [];
    const pergunta = formulario.campos[Number(indicePergunta)];
    return [
      {
        formularioId: formulario.id,
        perguntaId: pergunta?.id,
        mensagem: mensagemDaPropriedade(propriedade, !!pergunta),
      },
    ];
  });
}

export function localizarItens({ formularios }: RascunhoEmMemoria): ReadonlyMap<string, string> {
  const locais = new Map<string, string>();
  formularios.forEach((formulario, indiceFormulario) => {
    const localFormulario = formulario.titulo.trim() || `Formulário ${indiceFormulario + 1}`;
    locais.set(formulario.id, localFormulario);
    formulario.campos.forEach((pergunta, indicePergunta) => {
      locais.set(pergunta.id, `${localFormulario} — Pergunta ${indicePergunta + 1}`);
    });
  });
  return locais;
}

function mensagemDaPropriedade(propriedade: string | undefined, pergunta: boolean): string {
  const atributo = propriedade?.split(/[.\[]/, 1)[0];
  switch (atributo) {
    case 'titulo':
      return 'Revise o título.';
    case 'descricao':
      return 'Revise a descrição.';
    case 'campos':
      return 'Revise a lista de perguntas.';
    case 'rotulo':
      return 'Revise o enunciado.';
    case 'tipo':
      return 'Revise o tipo da pergunta.';
    case 'obrigatorio':
      return 'Revise a obrigatoriedade.';
    case 'apresentacao':
      return 'Revise a apresentação.';
    case 'opcoes':
      return 'Revise as opções locais.';
    case 'classificacoesOpcoes':
      return 'Revise as classificações das opções locais.';
    case 'tipoOpcoesId':
      return 'Revise a origem das opções.';
    case 'minimoSelecoes':
      return 'Revise o mínimo de escolhas.';
    case 'maximoSelecoes':
      return 'Revise o máximo de escolhas.';
    default:
      return pergunta
        ? 'Revise a configuração desta pergunta.'
        : 'Revise a configuração deste formulário.';
  }
}
