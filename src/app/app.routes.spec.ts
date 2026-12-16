import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppShell } from './app-shell';
import { routes } from './app.routes';
import { DefinicaoConvite } from './formulario.service';
import { SessaoService } from './sessao.service';

const rotaNovaColeta = '/coletas/nova';
const rotaSessao = '/api/sessao';
const finalidade = 'Entender as necessidades da equipe';
const formulariosRecebidos = '/api/convites-recebidos/convite-teste/formularios';
const formularioRecebido = `${formulariosRecebidos}/form-teste`;
const definicaoRecebida: DefinicaoConvite = {
  coletaId: 'coleta-teste',
  finalidade,
  estadoParticipacao: 'ABERTA',
  modalidade: 'ANONIMA',
  participacaoCompleta: false,
  prazoParticipacao: null,
  formularios: [
    {
      formularioId: 'form-teste',
      versaoId: 'versao-teste',
      formularioConcluido: false,
      campos: [
        {
          id: 'campo-texto',
          tipo: 'TEXTO_CURTO',
          rotulo: 'Sua sugestão',
          obrigatorio: true,
          ordem: 1,
        },
        {
          id: 'campo-opcoes',
          tipo: 'SELECAO_UNICA',
          rotulo: 'Departamento',
          obrigatorio: false,
          ordem: 2,
          apresentacao: 'COMBOBOX',
          disponibilizacao: 'SOB_DEMANDA',
        },
      ],
    },
  ],
};
const rascunhoRecebido = {
  versaoId: 'versao-teste',
  respostas: [{ campoId: 'campo-texto', valor: 'Rascunho compartilhado' }],
  editavel: true,
};

function obterFinalidade(pagina: HTMLElement): HTMLTextAreaElement {
  const campo = pagina.querySelector('textarea');
  if (!campo) throw new Error('Campo de finalidade não encontrado');
  return campo;
}

function preencherFinalidade(campo: HTMLTextAreaElement): void {
  campo.value = finalidade;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Collection routes', () => {
  let urlAnterior: string;
  let tituloAnterior: string;
  let http: HttpTestingController;

  beforeEach(() => {
    urlAnterior = window.location.href;
    tituloAnterior = document.title;
    TestBed.configureTestingModule({
      imports: [AppShell],
      providers: [
        provideRouter(routes),
        { provide: PlatformLocation, useClass: BrowserPlatformLocation },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    window.history.replaceState(null, '', urlAnterior);
    document.title = tituloAnterior;
    http.verify();
  });

  async function abrirPagina(url: string) {
    window.history.replaceState(null, '', url);
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();
    TestBed.inject(Router).initialNavigation();
    await fixture.whenStable();
    return fixture;
  }

  it('opens the homepage with the collection, account and option catalog links without API calls', async () => {
    const fixture = await abrirPagina('/');
    const pagina: HTMLElement = fixture.nativeElement;
    const links = [...pagina.querySelectorAll('a')].map((link) => [
      link.textContent.trim(),
      link.href,
    ]);

    expect(pagina.querySelector('h1')?.textContent).toBe('Forms');
    expect(links).toEqual([
      ['Criar Coleta', new URL(rotaNovaColeta, window.location.origin).href],
      ['Minhas Coletas', new URL('/minhas-coletas', window.location.origin).href],
      ['Convites recebidos', new URL('/convites-recebidos', window.location.origin).href],
      ['Tipos de Opções', new URL('/tipos-de-opcoes', window.location.origin).href],
    ]);
    expect(pagina.textContent).not.toContain('Este convite não está disponível');
    http.expectNone(() => true);
  });

  const listas = [
    {
      destino: 'minhas-coletas',
      api: '/api/coletas',
      titulo: 'Minhas Coletas',
      item: { coletaId: 'coleta-teste', finalidade },
      acao: `Administrar: ${finalidade}`,
      detalhe: '/minhas-coletas/coleta-teste/administracao',
      vazio: 'Nenhuma Coleta encontrada.',
    },
    {
      destino: 'convites-recebidos',
      api: '/api/convites-recebidos',
      titulo: 'Convites recebidos',
      item: { conviteId: 'convite-teste', finalidade },
      acao: `Abrir Formulários: ${finalidade}`,
      detalhe: '/convites-recebidos/convite-teste',
      vazio: 'Nenhum convite disponível para esta sessão.',
    },
  ];

  describe.each(listas)('$titulo', ({ destino, api, titulo, item, acao, detalhe, vazio }) => {
    it('waits for the session and displays only the matching list and action', async () => {
      const fixture = await abrirPagina(`/${destino}`);
      const pagina: HTMLElement = fixture.nativeElement;
      expect(pagina.querySelector('h1')?.textContent).toBe(titulo);
      expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
      http.expectNone(api);
      http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: true });
      const lista = http.expectOne({ method: 'GET', url: api });
      expect(lista.request.headers.has('Authorization')).toBe(false);
      lista.flush([item]);
      await fixture.whenStable();
      const links = pagina.querySelectorAll<HTMLAnchorElement>('li a');
      expect(links).toHaveLength(1);
      expect(links[0].textContent?.trim()).toBe(acao);
      expect(links[0].href).toBe(new URL(detalhe, window.location.origin).href);
    });

    it('offers a targeted sign-in after cancellation without requesting protected data', async () => {
      const fixture = await abrirPagina(`/${destino}?entrada=nao-concluida`);
      const pagina: HTMLElement = fixture.nativeElement;
      http.expectOne(rotaSessao).flush({ autenticada: false });
      await fixture.whenStable();
      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível concluir a entrada',
      );
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(
        `${rotaSessao}/entrar?destino=${destino}`,
      );
      expect(window.location.pathname).toBe(`/${destino}`);
      http.expectNone(api);
    });

    it('offers sign-in without a list if the session expires before the list responds', async () => {
      const fixture = await abrirPagina(`/${destino}`);
      const pagina: HTMLElement = fixture.nativeElement;
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne(api).flush({}, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      expect(pagina.querySelector('a')?.textContent).toBe('Entrar com Google');
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(
        `${rotaSessao}/entrar?destino=${destino}`,
      );
      expect(pagina.textContent).not.toContain(vazio);
    });

    it('distinguishes a failed read from a confirmed empty list', async () => {
      const fixture = await abrirPagina(`/${destino}`);
      const pagina: HTMLElement = fixture.nativeElement;
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne(api).flush({}, { status: 503, statusText: 'Unavailable' });
      await fixture.whenStable();
      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível carregar',
      );
      expect(pagina.textContent).not.toContain(vazio);
      pagina.querySelector('button')?.click();
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne(api).flush([]);
      await fixture.whenStable();
      expect(pagina.querySelector('[role="status"]')?.textContent).toBe(vazio);
      expect(pagina.querySelector('[role="alert"]')).toBeNull();
    });
  });

  it('allows another attempt after an unsuccessful sign-in without using the external API host', async () => {
    const meta = document.createElement('meta');
    meta.name = 'forms-api-base-url';
    meta.content = 'https://api.example.test';
    document.head.prepend(meta);
    try {
      const retorno = `${rotaNovaColeta}?entrada=nao-concluida`;
      const fixture = await abrirPagina(retorno);
      const pagina: HTMLElement = fixture.nativeElement;
      http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: false });
      await fixture.whenStable();

      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
        'Não foi possível concluir a entrada',
      );
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(`${rotaSessao}/entrar`);
      expect(pagina.querySelector('form')).toBeNull();
      expect(window.location.pathname + window.location.search).toBe(retorno);
      http.expectNone(() => true);
    } finally {
      meta.remove();
    }
  });

  it('accepts a purpose through a labeled field after the server confirms sign-in', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
    const pagina: HTMLElement = fixture.nativeElement;
    expect(pagina.querySelector('form')).toBeNull();
    http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: true });
    await fixture.whenStable();
    const campo = obterFinalidade(pagina);

    expect(pagina.querySelector('h1')?.textContent).toBe('Nova Coleta');
    expect(campo.labels?.[0]?.textContent).toBe('Finalidade da Coleta');
    expect(campo.value).toBe('');

    preencherFinalidade(campo);
    await fixture.whenStable();

    expect(campo.value).toBe(finalidade);

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/', { replaceUrl: true });
    await fixture.whenStable();
    expect(pagina.querySelector('h1')?.textContent).toBe('Forms');

    await router.navigateByUrl(rotaNovaColeta, { replaceUrl: true });
    await fixture.whenStable();
    http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: true });
    await fixture.whenStable();
    expect(obterFinalidade(pagina).value).toBe('');
  });

  it('keeps the creation action disabled after typing and describes the prerequisite', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
    http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: true });
    await fixture.whenStable();
    const pagina: HTMLElement = fixture.nativeElement;
    const botao = pagina.querySelector<HTMLButtonElement>('#criar-coleta');
    if (!botao) throw new Error('Botão de criação não encontrado');

    expect(botao.disabled).toBe(true);
    preencherFinalidade(obterFinalidade(pagina));
    await fixture.whenStable();

    expect(botao.textContent?.trim()).toBe('Criar Coleta');
    expect(botao.disabled).toBe(true);
    const descricao = botao.getAttribute('aria-describedby');
    expect(pagina.querySelector(`[id="${descricao}"]`)?.textContent).toContain(
      'configure pelo menos um formulário',
    );

    botao.click();
    await fixture.whenStable();
    expect(window.location.pathname).toBe(rotaNovaColeta);
  });

  function recebida(method: string, url: string) {
    const request = http.expectOne({ method, url });
    expect(request.request.headers.has('Authorization')).toBe(false);
    return request;
  }

  async function abrirConviteRecebido() {
    const fixture = await abrirPagina('/convites-recebidos/convite-teste');
    recebida('GET', formulariosRecebidos).flush(definicaoRecebida);
    return fixture;
  }

  it('opens an account invitation, shares its saved draft and loads options on demand', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
    await fixture.whenStable();
    expect(pagina.querySelector('h1')?.textContent).toBe(finalidade);
    expect(pagina.querySelector('input')?.value).toBe('Rascunho compartilhado');
    expect(pagina.textContent).not.toMatch(/Administrar|Resultados|Formulário concluído/);
    const opcoes = `${formularioRecebido}/campos/campo-opcoes/opcoes`;
    http.expectNone(opcoes);
    pagina.querySelector('select')?.dispatchEvent(new Event('focus'));
    recebida('GET', opcoes).flush([{ id: 'suporte', rotulo: 'Suporte', classificacao: 'COMUM' }]);
    await fixture.whenStable();
    expect(pagina.querySelector('select')?.textContent).toContain('Suporte');
    [...pagina.querySelectorAll('button')]
      .find((item) => item.textContent?.trim() === 'Salvar rascunho')
      ?.click();
    const salvar = recebida('PUT', `${formularioRecebido}/rascunho`);
    expect(salvar.request.body).toEqual({
      versaoId: 'versao-teste',
      respostas: rascunhoRecebido.respostas,
    });
    salvar.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Rascunho salvo');
    expect(pagina.textContent).not.toContain('Formulário concluído');
    expect(pagina.querySelector('.submit-button')).not.toBeNull();
  });

  it('submits by account and replaces the editor with the definitive response', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
    await fixture.whenStable();
    pagina.querySelector<HTMLButtonElement>('.submit-button')?.click();
    const envio = recebida('POST', `${formularioRecebido}/respostas`);
    expect(envio.request.body).toEqual({
      versaoId: 'versao-teste',
      respostas: rascunhoRecebido.respostas,
    });
    envio.flush(
      { formularioConcluido: true, participacaoCompleta: true },
      { status: 201, statusText: 'Created' },
    );
    await fixture.whenStable();
    recebida('GET', `${formularioRecebido}/resposta`).flush({
      versaoId: 'versao-teste',
      respostas: rascunhoRecebido.respostas,
    });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Participação concluída');
    expect(pagina.querySelector('.resposta-textual')?.textContent).toBe('Rascunho compartilhado');
    expect(pagina.querySelector('.submit-button')).toBeNull();
  });

  it.each(['concluído', 'encerrado'])(
    'reconciles a submission conflict as %s without resubmitting',
    async (estado) => {
      const fixture = await abrirConviteRecebido();
      const pagina: HTMLElement = fixture.nativeElement;
      recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
      await fixture.whenStable();
      pagina.querySelector<HTMLButtonElement>('.submit-button')?.click();
      recebida('POST', `${formularioRecebido}/respostas`).flush(
        {},
        { status: 409, statusText: 'Conflict' },
      );
      recebida('GET', formulariosRecebidos).flush({
        ...definicaoRecebida,
        estadoParticipacao: estado === 'encerrado' ? 'ENCERRADA' : 'ABERTA',
        formularios: [
          { ...definicaoRecebida.formularios[0], formularioConcluido: estado === 'concluído' },
        ],
      });
      await fixture.whenStable();
      if (estado === 'concluído') {
        recebida('GET', `${formularioRecebido}/resposta`).flush({
          versaoId: 'versao-teste',
          respostas: rascunhoRecebido.respostas,
        });
        await fixture.whenStable();
        expect(pagina.textContent).toContain('Formulário concluído');
      } else {
        recebida('GET', `${formularioRecebido}/rascunho`).flush({
          ...rascunhoRecebido,
          editavel: false,
        });
        await fixture.whenStable();
        expect(pagina.textContent).toContain('Esta coleta foi encerrada');
        expect(pagina.querySelector('input')?.readOnly).toBe(true);
        expect(pagina.querySelector('input')?.value).toBe('Rascunho compartilhado');
      }
      expect(pagina.textContent).not.toContain('Salvar rascunho');
      expect(pagina.querySelector('.submit-button')).toBeNull();
      http.expectNone({ method: 'POST', url: `${formularioRecebido}/respostas` });
    },
  );

  it('does not treat a draft read failure as missing and confirms access after a draft 404', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(
      {},
      { status: 503, statusText: 'Unavailable' },
    );
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Não foi possível carregar o rascunho');
    expect(pagina.querySelector('input')).toBeNull();
    pagina.querySelector('button')?.click();
    recebida('GET', `${formularioRecebido}/rascunho`).flush(
      {},
      { status: 404, statusText: 'Not Found' },
    );
    const progresso = recebida('GET', formulariosRecebidos);
    await fixture.whenStable();
    expect(pagina.querySelector('input')).toBeNull();
    progresso.flush(definicaoRecebida);
    await fixture.whenStable();
    expect(pagina.querySelector('input')?.value).toBe('');
    expect(pagina.querySelector('.submit-button')).not.toBeNull();
  });

  it('clears a received invitation and its draft when a later protected read returns 401', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
    await fixture.whenStable();
    pagina.querySelector('select')?.dispatchEvent(new Event('focus'));
    recebida('GET', `${formularioRecebido}/campos/campo-opcoes/opcoes`).flush(
      {},
      { status: 401, statusText: 'Unauthorized' },
    );
    await fixture.whenStable();
    expect(pagina.textContent).not.toContain(finalidade);
    expect(pagina.querySelector('input, select, button')).toBeNull();
    expect(pagina.querySelector('a')?.getAttribute('href')).toBe(
      `${rotaSessao}/entrar?destino=convites-recebidos`,
    );
    expect(window.location.pathname).toBe('/convites-recebidos/convite-teste');
  });

  it('does not expose data or actions for an unavailable account invitation', async () => {
    const fixture = await abrirPagina('/convites-recebidos/convite-teste#credencial-ignorada');
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', formulariosRecebidos).flush(
      { finalidade, mensagem: 'Detalhe privado' },
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Este convite não está disponível');
    expect(pagina.textContent).not.toMatch(/Detalhe privado|Entender as necessidades/);
    expect(pagina.querySelector('input, button, a')).toBeNull();
  });

  it('cancels old invitation and form reads when navigating by keyboard or changing invitation', async () => {
    const fixture = await abrirPagina('/convites-recebidos/convite-teste');
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', formulariosRecebidos).flush({
      ...definicaoRecebida,
      formularios: [
        ...definicaoRecebida.formularios,
        { ...definicaoRecebida.formularios[0], formularioId: 'form-segundo' },
      ],
    });
    const primeiro = recebida('GET', `${formularioRecebido}/rascunho`);
    await fixture.whenStable();
    const [aba1, aba2] = pagina.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    aba1.focus();
    aba1.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    const segundo = recebida('GET', `${formulariosRecebidos}/form-segundo/rascunho`);
    await fixture.whenStable();
    expect(primeiro.cancelled).toBe(true);
    expect(document.activeElement).toBe(aba2);
    expect(aba2.getAttribute('aria-selected')).toBe('true');
    await TestBed.inject(Router).navigateByUrl('/convites-recebidos/outro-convite');
    expect(segundo.cancelled).toBe(true);
    recebida('GET', '/api/convites-recebidos/outro-convite/formularios').flush(
      {},
      { status: 404, statusText: 'Not Found' },
    );
    await fixture.whenStable();
    expect(pagina.textContent).not.toContain(finalidade);
    expect(pagina.querySelector('input')).toBeNull();
  });

  it('cancels a pending account list read after a confirmed Forms sign-out', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    http.expectOne(rotaSessao).flush({ autenticada: true });
    const listaAnterior = http.expectOne('/api/coletas');
    TestBed.inject(SessaoService).sair().subscribe();
    http
      .expectOne({ method: 'POST', url: `${rotaSessao}/sair` })
      .flush(null, { status: 204, statusText: 'No Content' });
    expect(listaAnterior.cancelled).toBe(true);
    http.expectOne(rotaSessao).flush({ autenticada: false });
    await fixture.whenStable();
    const pagina: HTMLElement = fixture.nativeElement;
    expect(pagina.querySelector('a')?.textContent).toBe('Entrar com Google');
    expect(pagina.querySelector('li')).toBeNull();
  });

  it('does not confirm or repeat a draft rejected because of origin', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
    await fixture.whenStable();
    [...pagina.querySelectorAll('button')]
      .find((item) => item.textContent?.trim() === 'Salvar rascunho')
      ?.click();
    recebida('PUT', `${formularioRecebido}/rascunho`).flush(
      {},
      { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();
    expect(pagina.textContent).toContain('A operação foi recusada');
    expect(pagina.textContent).not.toContain('Rascunho salvo');
    expect(pagina.querySelector('input')?.value).toBe('Rascunho compartilhado');
    http.expectNone({ method: 'PUT', url: `${formularioRecebido}/rascunho` });
  });

  it('opens the invitation at its existing address with its credential and without consulting the session', async () => {
    const fixture = await abrirPagina('/coletas/coleta-teste/formulario#convite%20teste');
    const pagina: HTMLElement = fixture.nativeElement;
    const requisicao = http.expectOne({
      method: 'GET',
      url: '/api/coletas/coleta-teste/formularios',
    });
    expect(requisicao.request.headers.get('Authorization')).toBe('Bearer convite teste');
    requisicao.flush({
      coletaId: 'coleta-teste',
      finalidade: 'Conhecer a equipe',
      formularios: [
        {
          formularioId: 'form-teste',
          versaoId: 'versao-teste',
          formularioConcluido: false,
          campos: [
            {
              id: 'pergunta-teste',
              rotulo: 'Como podemos melhorar?',
              tipo: 'TEXTO_CURTO',
              obrigatorio: true,
              ordem: 1,
            },
          ],
        },
      ],
      participacaoCompleta: false,
      estadoParticipacao: 'ABERTA',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    } satisfies DefinicaoConvite);
    const rascunho = http.expectOne('/api/coletas/coleta-teste/formularios/form-teste/rascunho');
    expect(rascunho.request.headers.get('Authorization')).toBe('Bearer convite teste');
    rascunho.flush({ versaoId: 'versao-teste', respostas: [], editavel: true });
    await fixture.whenStable();

    expect(pagina.querySelector('h1')?.textContent).toBe('Conhecer a equipe');
    expect(pagina.querySelector('label')?.textContent).toContain('Como podemos melhorar?');
    expect(pagina.querySelector('input[type="text"]')).not.toBeNull();
    expect(window.location.hash).toBe('#convite%20teste');
    http.expectNone((req) => req.url.startsWith(rotaSessao));
  });

  it('loads the public option catalog without consulting the session or adding a Bearer', async () => {
    const fixture = await abrirPagina('/tipos-de-opcoes');
    const pagina: HTMLElement = fixture.nativeElement;
    const requisicao = http.expectOne({ method: 'GET', url: '/api/tipos-de-opcoes' });
    expect(requisicao.request.headers.has('Authorization')).toBe(false);
    requisicao.flush([
      {
        tipoOpcoesId: 'tipo-teste',
        versaoId: 'versao-teste',
        nome: 'Departamentos',
        disponibilizacao: 'SOB_DEMANDA',
      },
    ]);
    await fixture.whenStable();

    expect(pagina.querySelector('h1')?.textContent).toBe('Tipos de Opções');
    expect(pagina.querySelector('li a')?.textContent).toContain('Departamentos');
    http.expectNone(() => true);
  });

  it('uses the published field and version for the invitation after the option type has changed', async () => {
    const catalogo = '/tipos-de-opcoes/tipo-teste';
    const convite = '/coletas/coleta-teste/formulario#convite-ficticio';
    const formularios = '/api/coletas/coleta-teste/formularios';
    const fixture = await abrirPagina(catalogo);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne({ method: 'GET', url: `/api${catalogo}` }).flush({
      tipoOpcoesId: 'tipo-teste',
      versaoId: 'versao-atual',
      nome: 'Departamentos',
      disponibilizacao: 'SOB_DEMANDA',
      opcoes: [{ id: 'opcao-nova', rotulo: 'Compras', classificacao: 'COMUM' }],
    });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Compras');

    await TestBed.inject(Router).navigateByUrl(convite, { replaceUrl: true });
    await fixture.whenStable();
    http.expectOne({ method: 'GET', url: formularios }).flush({
      coletaId: 'coleta-teste',
      finalidade: 'Conhecer a equipe',
      formularios: [
        {
          formularioId: 'form-teste',
          versaoId: 'versao-publicada',
          formularioConcluido: false,
          campos: [
            {
              id: 'campo-departamento',
              rotulo: 'Qual é seu departamento?',
              tipo: 'SELECAO_UNICA',
              obrigatorio: true,
              ordem: 1,
              apresentacao: 'COMBOBOX',
              disponibilizacao: 'SOB_DEMANDA',
            },
          ],
        },
      ],
      participacaoCompleta: false,
      estadoParticipacao: 'ABERTA',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    } satisfies DefinicaoConvite);
    http
      .expectOne(`${formularios}/form-teste/rascunho`)
      .flush({ versaoId: 'versao-publicada', respostas: [], editavel: true });
    const urlOpcoes = `${formularios}/form-teste/campos/campo-departamento/opcoes`;
    await fixture.whenStable();
    http.expectNone(urlOpcoes);
    const seletor = pagina.querySelector('select');
    if (!seletor) throw new Error('Campo de seleção não encontrado');
    seletor.dispatchEvent(new Event('focus'));
    const opcoes = http.expectOne({ method: 'GET', url: urlOpcoes });
    expect(opcoes.request.headers.get('Authorization')).toBe('Bearer convite-ficticio');
    opcoes.flush([{ id: 'opcao-publicada', rotulo: 'Suporte', classificacao: 'COMUM' }]);
    await fixture.whenStable();
    expect(seletor.textContent).toContain('Suporte');
    expect(seletor.textContent).not.toContain('Compras');

    seletor.value = 'opcao-publicada';
    seletor.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    const enviar = pagina.querySelector<HTMLButtonElement>('.submit-button');
    if (!enviar) throw new Error('Botão de submissão não encontrado');
    enviar.click();
    const resposta = http.expectOne({ method: 'POST', url: `${formularios}/form-teste/respostas` });
    expect(resposta.request.body).toEqual({
      versaoId: 'versao-publicada',
      respostas: [{ campoId: 'campo-departamento', opcaoIds: ['opcao-publicada'] }],
    });
    resposta.flush(
      { formularioConcluido: true, participacaoCompleta: true },
      { status: 201, statusText: 'Created' },
    );
    http.expectNone((req) => req.url.startsWith('/api/tipos-de-opcoes'));
  });

  it('does not offer an implicit submit or show a result when pressing Enter in the purpose field', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
    http.expectOne({ method: 'GET', url: rotaSessao }).flush({ autenticada: true });
    await fixture.whenStable();
    const pagina: HTMLElement = fixture.nativeElement;
    const campo = obterFinalidade(pagina);
    preencherFinalidade(campo);
    await fixture.whenStable();
    const textoInicial = pagina.textContent;

    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    campo.form?.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(pagina.textContent).toBe(textoInicial);
    expect(pagina.querySelector('a[href]')).toBeNull();
    expect(window.location.pathname).toBe(rotaNovaColeta);
  });
});
