import { TestBed } from '@angular/core/testing';
import { ConfiguradorColeta } from './configurador-coleta';
import { criarRascunho, montarDefinicao } from './definicao-coleta';

async function abrirEditor() {
  const rascunho = criarRascunho();
  const fixture = TestBed.createComponent(ConfiguradorColeta);
  fixture.componentRef.setInput('formularios', rascunho.controls.formularios);
  await fixture.whenStable();
  const pagina: HTMLElement = fixture.nativeElement;

  function campo(rotulo: string) {
    const controle = Array.from(pagina.querySelectorAll('label')).find(
      (label) => label.textContent?.trim() === rotulo,
    )?.control;
    if (!controle) throw new Error(`Campo não encontrado: ${rotulo}`);
    return controle;
  }

  async function preencher(rotulo: string, valor: string) {
    const controle = campo(rotulo);
    if (
      controle instanceof HTMLInputElement ||
      controle instanceof HTMLTextAreaElement ||
      controle instanceof HTMLSelectElement
    ) {
      controle.value = valor;
      controle.dispatchEvent(
        new Event(controle instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
      );
      await fixture.whenStable();
    } else {
      throw new Error(`Controle inesperado: ${rotulo}`);
    }
  }

  async function acionar(nome: string) {
    const botao = Array.from(pagina.querySelectorAll('button')).find(
      (item) =>
        (
          item.getAttribute('aria-label') ??
          item.querySelector('.tab-number + span > span')?.textContent ??
          item.textContent
        )?.trim() === nome,
    );
    if (!botao || botao.disabled) throw new Error(`Ação indisponível: ${nome}`);
    botao.focus();
    botao.click();
    await fixture.whenStable();
  }

  return {
    pagina,
    campo,
    preencher,
    acionar,
    definicao: () => montarDefinicao(rascunho.getRawValue()),
  };
}

describe('Configurador de coleta', () => {
  it('mantém a edição ao alternar e envia os itens na ordem escolhida, mesmo após remoções', async () => {
    const { pagina, campo, preencher, acionar, definicao } = await abrirEditor();
    await acionar('Adicionar formulário');
    expect(document.activeElement).toBe(campo('Título (opcional)'));
    await preencher('Título (opcional)', 'Materiais');
    await preencher('Descrição (opcional)', 'Itens da equipe');
    await acionar('Adicionar pergunta');
    await preencher('Enunciado', 'Qual material?');
    await acionar('Adicionar pergunta');
    const enunciados = pagina.querySelectorAll<HTMLInputElement>('input[id$="-rotulo"]');
    enunciados[1].value = 'Quando precisa?';
    enunciados[1].dispatchEvent(new Event('input'));
    await acionar('Subir pergunta 2');
    expect(document.activeElement).toBe(enunciados[1]);

    await acionar('Adicionar formulário');
    await preencher('Título (opcional)', 'Prazos');
    await acionar('Adicionar pergunta');
    await preencher('Enunciado', 'Qual prazo?');
    await acionar('Subir formulário 2');
    expect(
      pagina.querySelector('section[aria-labelledby="formulario-ativo"] h2')?.textContent,
    ).toBe('Prazos');
    await acionar('Materiais');
    expect(
      pagina.querySelector('section[aria-labelledby="formulario-ativo"] h2')?.textContent,
    ).toBe('Materiais');
    expect(campo('Descrição (opcional)')).toHaveProperty('value', 'Itens da equipe');
    await acionar('Adicionar pergunta');
    await acionar('Remover pergunta 3');
    await acionar('Adicionar formulário');
    await acionar('Remover formulário 3');

    expect(definicao().formularios).toEqual([
      {
        titulo: 'Prazos',
        campos: [{ rotulo: 'Qual prazo?', tipo: 'TEXTO_CURTO', obrigatorio: true }],
      },
      {
        titulo: 'Materiais',
        descricao: 'Itens da equipe',
        campos: [
          { rotulo: 'Quando precisa?', tipo: 'TEXTO_CURTO', obrigatorio: true },
          { rotulo: 'Qual material?', tipo: 'TEXTO_CURTO', obrigatorio: true },
        ],
      },
    ]);
  });

  it('oferece apresentações e limites por tipo, preserva declarações e omite configurações de seleção para texto', async () => {
    const { pagina, campo, preencher, acionar, definicao } = await abrirEditor();
    await acionar('Adicionar formulário');
    await acionar('Adicionar pergunta');
    await preencher('Enunciado', 'Quais itens?');
    campo('Resposta obrigatória').click();

    await preencher('Tipo da pergunta', 'SELECAO_UNICA');
    expect(campo('Apresentação')).toHaveProperty('value', 'BOTOES_RADIO');
    expect(pagina.textContent).toContain('Combobox');
    expect(pagina.querySelector('input[type="number"]')).toBeNull();
    await preencher('Opção 1', 'Desconheço');
    await preencher('Classificação da opção 1', 'NAO_SEI');
    await acionar('Adicionar opção');
    await preencher('Opção 2', 'Não se aplica');
    await preencher('Classificação da opção 2', 'NAO_SE_APLICA');

    await preencher('Tipo da pergunta', 'SELECAO_MULTIPLA');
    expect(campo('Apresentação')).toHaveProperty('value', 'CAIXAS_SELECAO');
    expect(pagina.textContent).not.toContain('Botões de rádio');
    expect(pagina.textContent).toContain('Combobox multisseleção');
    await preencher('Apresentação', 'COMBOBOX');
    await preencher('Máximo de escolhas (opcional)', '2');
    expect(definicao().formularios[0].campos).toEqual([
      {
        rotulo: 'Quais itens?',
        tipo: 'SELECAO_MULTIPLA',
        obrigatorio: false,
        apresentacao: 'COMBOBOX',
        opcoes: ['Desconheço', 'Não se aplica'],
        classificacoesOpcoes: [
          { indice: 0, classificacao: 'NAO_SEI' },
          { indice: 1, classificacao: 'NAO_SE_APLICA' },
        ],
        maximoSelecoes: 2,
      },
    ]);

    await preencher('Tipo da pergunta', 'TEXTO_AMPLO');
    expect(pagina.textContent).not.toContain('Origem: opções locais');
    expect(pagina.querySelector('input[type="number"]')).toBeNull();
    expect(definicao().formularios[0].campos).toEqual([
      { rotulo: 'Quais itens?', tipo: 'TEXTO_AMPLO', obrigatorio: false },
    ]);
  });
});
