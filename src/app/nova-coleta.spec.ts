import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NovaColeta } from './nova-coleta';

const rota = '/api/coletas';
const sessao = '/api/sessao';
const sair = `${sessao}/sair`;
const rotaCatalogo = '/api/tipos-de-opcoes';
const tipoPublico = '136eb873-4e56-4865-b9f3-0bb81b285563';
const resumoPublico = {
  tipoOpcoesId: tipoPublico,
  nome: 'Departamentos',
  disponibilizacao: 'SOB_DEMANDA',
  versaoId: 'versao-publica',
};
const link = 'https://forms.example.test/coletas/teste/distribuicao#fragmento-ficticio';

describe('Criação de Coleta', () => {
  let fixture: ComponentFixture<NovaColeta>;
  let pagina: HTMLElement;
  let http: HttpTestingController;
  let hostExterno: HTMLMetaElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [NovaColeta],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(NovaColeta);
    pagina = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    hostExterno?.remove();
    http.verify();
  });

  async function confirmarSessao(autenticada = true) {
    const requisicao = http.expectOne({ method: 'GET', url: sessao });
    expect(requisicao.request.headers.has('Authorization')).toBe(false);
    requisicao.flush({ autenticada });
    await fixture.whenStable();
  }

  function elemento<T extends HTMLElement>(seletor: string): T {
    const encontrado = pagina.querySelector<T>(seletor);
    if (!encontrado) throw new Error(`Não encontrado: ${seletor}`);
    return encontrado;
  }

  function criar() {
    return elemento<HTMLButtonElement>('#criar-coleta');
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
    botao.click();
    await fixture.whenStable();
  }

  async function preencher(seletor: string, valor: string) {
    const controle = elemento<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(seletor);
    controle.value = valor;
    controle.dispatchEvent(
      new Event(controle instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
    await fixture.whenStable();
  }

  async function adicionarFormulario(titulo: string, pergunta: string) {
    await acionar('Adicionar formulário');
    await preencher('input[id$="-titulo"]', titulo);
    await acionar('Adicionar pergunta');
    await preencher('input[id$="-rotulo"]', pergunta);
  }

  async function adicionarSelecaoMultipla() {
    await preencher('select[id$="-tipo"]', 'SELECAO_MULTIPLA');
    await preencher('input[id$="-opcao-0"]', 'Caderno');
    await acionar('Adicionar opção');
    await preencher('input[id$="-opcao-1"]', 'Caneta');
  }

  it('só monta o editor após verificar a sessão e oferece entrada explícita quando desconectada', async () => {
    expect(elemento('[role="status"]').textContent).toContain('Verificando a sessão');
    expect(pagina.querySelector('form, app-configurador-coleta, a')).toBeNull();
    await confirmarSessao(false);

    const entrada = elemento<HTMLAnchorElement>('a');
    expect(entrada.getAttribute('href')).toBe(`${sessao}/entrar`);
    expect(entrada.textContent?.trim()).toBe('Entrar com Google');
    expect(entrada.target).toBe('');
    expect(document.activeElement).toBe(entrada);
    expect(pagina.querySelector('form, app-configurador-coleta')).toBeNull();
    http.expectNone((req) => req.url !== sessao);
  });

  it('mantém a criação fechada até uma nova consulta de sessão bem-sucedida', async () => {
    http.expectOne(sessao).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(elemento('[role="alert"]').textContent).toContain('Não foi possível verificar o acesso');
    expect(pagina.textContent).not.toContain('Não foi possível concluir a entrada');
    expect(pagina.querySelector('form')).toBeNull();
    const verificar = elemento<HTMLButtonElement>('button');
    expect(document.activeElement).toBe(verificar);
    verificar.click();
    verificar.click();
    await fixture.whenStable();
    expect(pagina.querySelector('form')).toBeNull();
    await confirmarSessao();
    expect(document.activeElement).toBe(elemento('#finalidade'));
    expect(pagina.querySelector('app-configurador-coleta')).not.toBeNull();
    http.expectNone(rota);
  });

  it('avisa sobre o preenchimento pendente e não sai ao cancelar', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Materiais');
    await adicionarFormulario('Entrega', 'Qual prazo?');
    await acionar('Sair da conta do Forms');
    expect(document.activeElement).toBe(elemento('#aviso-saida'));
    expect(pagina.textContent).toContain('perderá o preenchimento não enviado');
    expect(criar().disabled).toBe(true);
    await acionar('Cancelar saída');

    expect(elemento<HTMLTextAreaElement>('#finalidade').value).toBe('Materiais');
    expect(criar().disabled).toBe(false);
    http.expectNone(sair);
    http.expectNone(rota);
  });

  it('mantém o link disponível para cópia até receber 204 e então volta a exigir entrada', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Materiais');
    await adicionarFormulario('Entrega', 'Qual prazo?');
    await acionar('Criar Coleta');
    http.expectOne(rota).flush({ linkPrivado: link }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    await acionar('Sair da conta do Forms');
    expect(pagina.textContent).toContain('Copie o link privado antes de sair');
    expect(pagina.textContent).toContain('Copiar link privado');
    await acionar('Cancelar saída');
    expect(elemento<HTMLInputElement>('#link-privado').value).toBe(link);
    http.expectNone(sair);

    await acionar('Sair da conta do Forms');
    const confirmar = Array.from(pagina.querySelectorAll('button')).find(
      (botao) => botao.textContent?.trim() === 'Confirmar saída',
    );
    if (!confirmar) throw new Error('Confirmação da saída não encontrada');
    confirmar.click();
    confirmar.click();
    await fixture.whenStable();
    const requisicao = http.expectOne({ method: 'POST', url: sair });
    expect(requisicao.request.body).toBeNull();
    expect(elemento<HTMLInputElement>('#link-privado').value).toBe(link);
    requisicao.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(pagina.querySelector('form, #link-privado')).toBeNull();
    expect(document.activeElement).toBe(elemento('a'));
    http.expectNone(rota);
  });

  it.each([true, false])(
    'preserva o rascunho na saída incerta e reconcilia a sessão: autenticada=%s',
    async (autenticada) => {
      await confirmarSessao();
      await preencher('#finalidade', 'Materiais');
      await adicionarFormulario('Entrega', 'Qual prazo?');
      await acionar('Sair da conta do Forms');
      await acionar('Confirmar saída');
      http.expectOne(sair).flush({}, { status: 403, statusText: 'Forbidden' });
      await fixture.whenStable();
      expect(elemento('[role="alert"]').textContent).toContain(
        'Não foi possível confirmar a saída',
      );
      expect(elemento<HTMLTextAreaElement>('#finalidade').value).toBe('Materiais');
      expect(criar().disabled).toBe(true);
      elemento('form').dispatchEvent(
        new SubmitEvent('submit', { bubbles: true, cancelable: true }),
      );
      await acionar('Verificar sessão novamente');
      expect(criar().disabled).toBe(true);
      await confirmarSessao(autenticada);

      if (autenticada) {
        expect(elemento<HTMLTextAreaElement>('#finalidade').value).toBe('Materiais');
        expect(elemento<HTMLInputElement>('input[id$="-rotulo"]').value).toBe('Qual prazo?');
        expect(criar().disabled).toBe(false);
      } else {
        expect(pagina.querySelector('form')).toBeNull();
        expect(elemento('a').textContent).toContain('Entrar com Google');
      }
      http.expectNone(rota);
      http.expectNone(sair);
    },
  );

  it('requer definição válida, envia todos os formulários ordenados uma vez e só então disponibiliza o link privado', async () => {
    await confirmarSessao();
    expect(criar().disabled).toBe(true);
    await preencher('#finalidade', 'Levantar materiais');
    expect(criar().disabled).toBe(true);
    await adicionarFormulario('Escritório', '  ');
    expect(criar().disabled).toBe(true);
    await preencher('input[id$="-rotulo"]', 'Qual item?');
    await adicionarSelecaoMultipla();
    await preencher('textarea[id$="-descricao"]', 'Materiais de escritório');
    await preencher('.selection-limits label:first-child input', '1');
    await adicionarFormulario('Entrega', 'Qual prazo?');
    await acionar('Subir formulário 2');
    await preencher('#finalidade', '   ');
    expect(criar().disabled).toBe(true);
    await preencher('#finalidade', 'Levantar materiais');
    http.expectNone(rota);
    expect(criar().disabled).toBe(false);

    criar().click();
    elemento('form').dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    const requisicao = http.expectOne({ method: 'POST', url: rota });
    expect(requisicao.request.body).toEqual({
      finalidade: 'Levantar materiais',
      formularios: [
        {
          titulo: 'Entrega',
          campos: [{ rotulo: 'Qual prazo?', tipo: 'TEXTO_CURTO', obrigatorio: true }],
        },
        {
          titulo: 'Escritório',
          descricao: 'Materiais de escritório',
          campos: [
            {
              rotulo: 'Qual item?',
              tipo: 'SELECAO_MULTIPLA',
              obrigatorio: true,
              apresentacao: 'CAIXAS_SELECAO',
              opcoes: ['Caderno', 'Caneta'],
              minimoSelecoes: 1,
            },
          ],
        },
      ],
    });
    expect(criar().disabled).toBe(true);
    expect(elemento('#finalidade').matches(':disabled')).toBe(true);
    const controlesEditor = pagina.querySelectorAll(
      'app-configurador-coleta :is(input, textarea, select, button)',
    );
    expect(controlesEditor.length).toBeGreaterThan(0);
    expect(Array.from(controlesEditor).every((controle) => controle.matches(':disabled'))).toBe(
      true,
    );
    elemento<HTMLButtonElement>('[aria-label="Subir formulário 2"]').click();
    await fixture.whenStable();
    expect(elemento('.form-list li:first-child').textContent).toContain('Entrega');
    expect(pagina.querySelector('#link-privado')).toBeNull();
    requisicao.flush(
      { linkPrivado: link },
      { status: 201, statusText: 'Created', headers: { Location: '/coletas/teste/distribuicao' } },
    );
    await fixture.whenStable();

    const confirmacao = elemento('h2');
    expect(confirmacao.textContent).toContain('Coleta criada sem enviar convites');
    expect(document.activeElement).toBe(confirmacao);
    const campoLink = elemento<HTMLInputElement>('#link-privado');
    expect(campoLink.value).toBe(link);
    expect(campoLink.readOnly).toBe(true);
    expect(pagina.textContent).toContain('não será possível recuperá-lo');
    expect(pagina.querySelector('form')).toBeNull();
  });

  it('preserva a definição após 401 e só envia novamente por ação explícita com sessão confirmada', async () => {
    hostExterno = document.createElement('meta');
    hostExterno.name = 'forms-api-base-url';
    hostExterno.content = 'https://api.example.test';
    document.head.prepend(hostExterno);
    await confirmarSessao();
    await preencher('#finalidade', 'Materiais');
    await adicionarFormulario('Entrega', 'Qual prazo?');
    await acionar('Criar Coleta');
    const tentativa = http.expectOne({ method: 'POST', url: rota });
    tentativa.flush({}, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    const entrada = elemento<HTMLAnchorElement>('a');
    expect(entrada.getAttribute('href')).toBe(`${sessao}/entrar`);
    expect(entrada.target).toBe('_blank');
    expect(entrada.relList.contains('noopener')).toBe(true);
    expect(document.activeElement).toBe(entrada);
    expect(pagina.textContent).toContain('O preenchimento foi mantido nesta aba');
    expect(elemento<HTMLTextAreaElement>('#finalidade').value).toBe('Materiais');
    expect(criar().disabled).toBe(true);
    expect(pagina.querySelector('#link-privado')).toBeNull();
    elemento('form').dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    http.expectNone(() => true);

    await acionar('Retomar edição');
    expect(criar().disabled).toBe(true);
    await confirmarSessao(false);
    expect(criar().disabled).toBe(true);
    await acionar('Retomar edição');
    http.expectOne(sessao).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(pagina.textContent).toContain('O preenchimento continua nesta aba');
    expect(criar().disabled).toBe(true);

    const aposFalha = elemento<HTMLButtonElement>('button:not(:disabled)');
    aposFalha.click();
    aposFalha.click();
    await confirmarSessao();
    expect(elemento<HTMLInputElement>('input[id$="-rotulo"]').value).toBe('Qual prazo?');
    expect(criar().disabled).toBe(false);
    http.expectNone(() => true);

    await acionar('Criar Coleta');
    const reenvioExplicito = http.expectOne({ method: 'POST', url: rota });
    expect(reenvioExplicito.request.body).toEqual(tentativa.request.body);
    expect(reenvioExplicito.request.headers.has('Authorization')).toBe(false);
    reenvioExplicito.flush({ linkPrivado: link }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(elemento<HTMLInputElement>('#link-privado').value).toBe(link);
  });

  it('exibe limites incompatíveis junto à pergunta e impede o envio até a correção', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Levantar materiais');
    await adicionarFormulario('Materiais', 'Quais itens?');
    await adicionarSelecaoMultipla();
    await preencher('.selection-limits label:first-child input', '2');
    await preencher('.selection-limits label:last-child input', '1');
    expect(criar().disabled).toBe(true);
    expect(elemento('fieldset.question-card').textContent).toContain(
      'Os limites devem ser inteiros positivos',
    );
    http.expectNone(rota);
    await preencher('.selection-limits label:last-child input', '2');
    expect(criar().disabled).toBe(false);
    expect(elemento('fieldset.question-card').textContent).not.toContain(
      'Os limites devem ser inteiros positivos',
    );
  });

  it('mantém o 400 ligado ao item enviado e atualiza o resumo após reordenar ou remover itens', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Levantar materiais');
    await adicionarFormulario('Entrega', 'Qual prazo?');
    await adicionarFormulario('', 'Quais itens?');
    await adicionarSelecaoMultipla();
    await acionar('Adicionar pergunta');
    await preencher(
      'fieldset.question-card:nth-last-of-type(1) input[id$="-rotulo"]',
      'Qual justificativa?',
    );
    await acionar('Criar Coleta');
    const requisicao = http.expectOne({ method: 'POST', url: rota });
    requisicao.flush(
      { mensagem: 'Coleta inválida', pendencias: ['formularios[1].campos[0].maximoSelecoes'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    expect(elemento('#finalidade').matches(':enabled')).toBe(true);
    expect(elemento('[role="alert"]').textContent).toContain('Formulário 2 — Pergunta 1');
    await acionar('Subir formulário 2');
    await acionar('Subir pergunta 2');

    const [justificativa, itens] = pagina.querySelectorAll('fieldset.question-card');
    expect(justificativa.textContent).not.toContain('Revise o máximo de escolhas.');
    expect(itens.textContent).toContain('Revise o máximo de escolhas.');
    expect(elemento('[role="alert"]').textContent).toContain('Formulário 1 — Pergunta 2');
    expect(elemento<HTMLInputElement>('input[id$="-opcao-1"]').value).toBe('Caneta');

    await preencher('input[id$="-titulo"]', 'Materiais');
    expect(elemento('[role="alert"]').textContent).toContain('Materiais — Pergunta 2');
    await acionar('Remover pergunta 2');
    expect(elemento('[role="alert"]').textContent).not.toContain('Revise o máximo de escolhas.');
    await acionar('Entrega');
    expect(elemento<HTMLInputElement>('input[id$="-rotulo"]').value).toBe('Qual prazo?');
    expect(pagina.querySelector('#link-privado')).toBeNull();
    http.expectNone(rota);
  });

  it('envia uma origem por pergunta e reutiliza a consulta do catálogo ao trocar de painel', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Preparar a entrega');
    await adicionarFormulario('Entrega', 'Em qual local?');
    await preencher('select[id$="-tipo"]', 'SELECAO_UNICA');
    await preencher('input[id$="-opcao-0"]', 'Recepção');
    await preencher('select[id$="-origem-opcoes"]', 'CATALOGO');
    expect(pagina.textContent).toContain('Carregando Tipos de Opções');
    expect(criar().disabled).toBe(true);
    const catalogo = http.expectOne({ method: 'GET', url: rotaCatalogo });
    expect(catalogo.request.headers.has('Authorization')).toBe(false);
    expect(catalogo.request.body).toBeNull();
    catalogo.flush([resumoPublico]);
    await fixture.whenStable();
    expect(elemento('select[id$="-tipo-opcoes"]').textContent).toContain('Departamentos');
    expect(pagina.querySelector('input[id$="-opcao-0"]')).toBeNull();
    expect(criar().disabled).toBe(true);
    await preencher('select[id$="-tipo-opcoes"]', tipoPublico);
    await preencher('select[id$="-origem-opcoes"]', 'LOCAL');
    expect(elemento<HTMLInputElement>('input[id$="-opcao-0"]').value).toBe('Recepção');

    await adicionarFormulario('Materiais', 'Para quais departamentos?');
    await adicionarSelecaoMultipla();
    await preencher('select[id$="-classificacao-1"]', 'NAO_SEI');
    await preencher('select[id$="-origem-opcoes"]', 'CATALOGO');
    await preencher('select[id$="-tipo-opcoes"]', tipoPublico);
    await preencher('.selection-limits label:first-child input', '1');

    await adicionarFormulario('Observações', 'O que mais precisamos saber?');
    await preencher('select[id$="-tipo"]', 'SELECAO_UNICA');
    await preencher('select[id$="-origem-opcoes"]', 'CATALOGO');
    await preencher('select[id$="-tipo-opcoes"]', tipoPublico);
    await preencher('select[id$="-tipo"]', 'TEXTO_AMPLO');
    await acionar('Materiais');
    expect(elemento<HTMLSelectElement>('select[id$="-tipo-opcoes"]').value).toBe(tipoPublico);
    http.expectNone(rotaCatalogo);

    await acionar('Criar Coleta');
    const requisicao = http.expectOne({ method: 'POST', url: rota });
    expect(requisicao.request.body).toEqual({
      finalidade: 'Preparar a entrega',
      formularios: [
        {
          titulo: 'Entrega',
          campos: [
            {
              rotulo: 'Em qual local?',
              tipo: 'SELECAO_UNICA',
              obrigatorio: true,
              apresentacao: 'BOTOES_RADIO',
              opcoes: ['Recepção'],
            },
          ],
        },
        {
          titulo: 'Materiais',
          campos: [
            {
              rotulo: 'Para quais departamentos?',
              tipo: 'SELECAO_MULTIPLA',
              obrigatorio: true,
              apresentacao: 'CAIXAS_SELECAO',
              minimoSelecoes: 1,
              tipoOpcoesId: tipoPublico,
            },
          ],
        },
        {
          titulo: 'Observações',
          campos: [
            { rotulo: 'O que mais precisamos saber?', tipo: 'TEXTO_AMPLO', obrigatorio: true },
          ],
        },
      ],
    });
    requisicao.flush({ linkPrivado: link }, { status: 201, statusText: 'Created' });
  });

  it('localiza um Tipo pelo nome e vincula somente seu ID em seleção única', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Preparar a entrega');
    await adicionarFormulario('Entrega', 'Qual região?');
    await preencher('select[id$="-tipo"]', 'SELECAO_UNICA');
    await preencher('input[id$="-opcao-0"]', 'Recepção');
    await preencher('select[id$="-origem-opcoes"]', 'CATALOGO');
    const regioes = 'f4faf9af-c8bd-45d1-babf-d7db4d71ea10';
    http
      .expectOne({ method: 'GET', url: rotaCatalogo })
      .flush([resumoPublico, { ...resumoPublico, tipoOpcoesId: regioes, nome: 'Regiões' }]);
    await fixture.whenStable();

    const busca = 'input[id$="-tipo-opcoes-busca"]';
    const seletor = 'select[id$="-tipo-opcoes"]';
    await preencher(busca, 'regioes');
    expect(elemento(seletor).textContent).toContain('Regiões');
    expect(elemento(seletor).textContent).not.toContain('Departamentos');
    await preencher(seletor, regioes);
    await preencher(busca, 'sem correspondência');
    expect(pagina.textContent).toContain('Nenhum Tipo de Opções corresponde à busca');
    expect(elemento<HTMLSelectElement>(seletor).value).toBe(regioes);
    expect(criar().disabled).toBe(false);

    // O DOM de teste não submete implicitamente; verifique o cancelamento da ação padrão.
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    elemento(busca).dispatchEvent(enter);
    await fixture.whenStable();
    expect(enter.defaultPrevented).toBe(true);
    http.expectNone({ method: 'POST', url: rota });

    await acionar('Criar Coleta');
    const requisicao = http.expectOne({ method: 'POST', url: rota });
    expect(requisicao.request.headers.has('Authorization')).toBe(false);
    expect(requisicao.request.body).toEqual({
      finalidade: 'Preparar a entrega',
      formularios: [
        {
          titulo: 'Entrega',
          campos: [
            {
              rotulo: 'Qual região?',
              tipo: 'SELECAO_UNICA',
              obrigatorio: true,
              apresentacao: 'BOTOES_RADIO',
              tipoOpcoesId: regioes,
            },
          ],
        },
      ],
    });
    http.expectNone((req) => req.url.startsWith(rotaCatalogo));
    requisicao.flush({ linkPrivado: link }, { status: 201, statusText: 'Created' });
  });

  it('distingue a falha do catálogo vazio e mantém as opções locais utilizáveis sem vínculo', async () => {
    await confirmarSessao();
    await preencher('#finalidade', 'Preparar a entrega');
    await adicionarFormulario('Entrega', 'Em qual local?');
    await preencher('select[id$="-tipo"]', 'SELECAO_UNICA');
    await preencher('input[id$="-opcao-0"]', 'Recepção');
    await preencher('select[id$="-origem-opcoes"]', 'CATALOGO');
    http.expectOne(rotaCatalogo).flush({}, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    expect(elemento('[role="alert"]').textContent).toContain(
      'Não foi possível consultar o catálogo',
    );
    expect(pagina.textContent).not.toContain('Não há Tipos de Opções');
    expect(pagina.querySelector('select[id$="-tipo-opcoes"], input[type="search"]')).toBeNull();
    expect(criar().disabled).toBe(true);

    await acionar('Tentar carregar catálogo novamente');
    http.expectOne(rotaCatalogo).flush([]);
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Não há Tipos de Opções cadastrados');
    expect(pagina.querySelector('[role="alert"]')).toBeNull();
    expect(criar().disabled).toBe(true);
    await preencher('select[id$="-origem-opcoes"]', 'LOCAL');
    expect(criar().disabled).toBe(false);
    expect(elemento<HTMLInputElement>('input[id$="-opcao-0"]').value).toBe('Recepção');
    http.expectNone(rota);
  });

  it.each([
    [
      'falha de rede',
      (req: ReturnType<HttpTestingController['expectOne']>) =>
        req.error(new ProgressEvent('error')),
    ],
    [
      '201 sem link privado',
      (req: ReturnType<HttpTestingController['expectOne']>) =>
        req.flush({}, { status: 201, statusText: 'Created', headers: { Location: link } }),
    ],
    [
      '201 com link privado inválido',
      (req: ReturnType<HttpTestingController['expectOne']>) =>
        req.flush(
          { linkPrivado: 'https://forms.example.test/coletas/teste/distribuicao' },
          {
            status: 201,
            statusText: 'Created',
            headers: { Location: link },
          },
        ),
    ],
    [
      'status diferente de 201',
      (req: ReturnType<HttpTestingController['expectOne']>) => req.flush({ linkPrivado: link }),
    ],
  ] as const)(
    'preserva a definição e não confirma nem repete a criação: %s',
    async (_caso, responder) => {
      await confirmarSessao();
      await preencher('#finalidade', 'Levantar materiais');
      await adicionarFormulario('Materiais', 'Quais itens?');
      await acionar('Criar Coleta');
      responder(http.expectOne({ method: 'POST', url: rota }));
      await fixture.whenStable();

      expect(elemento('[role="alert"]').textContent).toContain(
        'Não foi possível confirmar a criação',
      );
      expect(elemento('#finalidade').matches(':enabled')).toBe(true);
      expect(elemento<HTMLTextAreaElement>('#finalidade').value).toBe('Levantar materiais');
      expect(elemento<HTMLInputElement>('input[id$="-rotulo"]').value).toBe('Quais itens?');
      expect(pagina.textContent).not.toContain('Coleta criada sem enviar convites');
      expect(pagina.querySelector('#link-privado')).toBeNull();
      http.expectNone(rota);
    },
  );
});
