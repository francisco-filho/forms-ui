import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppShell } from './app-shell';
import { routes } from './app.routes';
import { DefinicaoConvite } from './formulario.service';
import { ConfiguracaoColeta } from './lista-conta.service';
import { ResultadosColeta } from './resultados-coleta';
import { DestinoEntrada, SessaoService } from './sessao.service';

const rotaNovaColeta = '/coletas/nova';
const rotaSessao = '/api/sessao';
const finalidade = 'Entender as necessidades da equipe';
const rotaConfiguracao = '/minhas-coletas/coleta-teste/configuracao';
const apiConfiguracao = '/api/coletas/coleta-teste/configuracao';
const rotaResultados = '/minhas-coletas/coleta-teste/resultados';
const apiResultados = '/api/coletas/coleta-teste/resultados-encerrados';
const configuracaoPreparada: ConfiguracaoColeta = {
  finalidade,
  estadoParticipacao: 'EM_PREPARACAO',
  modalidade: 'ANONIMA',
  prazoParticipacao: '2030-12-31T18:45:00-03:00',
  formularios: [
    {
      formularioId: 'form-2',
      versaoId: 'versao-2',
      titulo: 'Materiais',
      descricao: 'Diga o que está faltando.',
      campos: [
        {
          id: 'campo-2',
          rotulo: 'O que precisamos comprar?',
          tipo: 'SELECAO_MULTIPLA',
          obrigatorio: true,
          ordem: 1,
          apresentacao: 'CAIXAS_SELECAO',
          minimoSelecoes: 1,
          maximoSelecoes: 2,
          opcoes: [
            { id: 'opcao-2', rotulo: 'Papel', classificacao: 'COMUM' },
            { id: 'opcao-1', rotulo: 'Caneta', classificacao: 'COMUM' },
          ],
        },
        { id: 'campo-1', rotulo: 'Qual a cor?', tipo: 'TEXTO_CURTO', obrigatorio: false, ordem: 2 },
      ],
    },
    {
      formularioId: 'form-1',
      versaoId: 'versao-1',
      campos: [
        { id: 'obs', rotulo: 'Observações', tipo: 'TEXTO_AMPLO', obrigatorio: false, ordem: 1 },
      ],
    },
  ],
  destinatarios: ['equipa-z@example.test', 'equipa-a@example.test'],
};
const resultadosIdentificados = {
  modalidade: 'IDENTIFICADA',
  respostas: [
    {
      respostaId: 'resposta-1',
      formularioId: 'form-materiais',
      tituloFormulario: 'Materiais da equipe',
      versaoId: 'versao-1',
      emailDestinatario: 'convite@example.test',
      campos: [
        {
          campoId: 'comentario',
          rotulo: 'Como vai usar?',
          tipo: 'TEXTO_AMPLO',
          valor: 'No dia a dia.\n<b>Para anotar ideias.</b>',
        },
        {
          campoId: 'materiais',
          rotulo: 'O que prefere?',
          tipo: 'SELECAO_MULTIPLA',
          opcoesSelecionadas: [
            { id: 'caderno', rotulo: 'Caderno', classificacao: 'COMUM' },
            { id: 'caneta', rotulo: 'Caneta', classificacao: 'COMUM' },
          ],
        },
      ],
    },
  ],
  perguntas: [
    {
      formularioId: 'form-materiais',
      tituloFormulario: 'Materiais da equipe',
      campoId: 'materiais',
      rotulo: 'O que prefere?',
      tipo: 'SELECAO_MULTIPLA',
      opcoes: [
        { opcaoId: 'caderno', rotulo: 'Caderno', classificacao: 'COMUM', quantidade: 1 },
        { opcaoId: 'caneta', rotulo: 'Caneta', classificacao: 'COMUM', quantidade: 1 },
        { opcaoId: 'pasta', rotulo: 'Pasta', classificacao: 'COMUM', quantidade: 0 },
      ],
    },
  ],
} satisfies ResultadosColeta;
const perguntaProtegida = {
  formularioId: 'form-capacitacao',
  campoId: 'dia',
  rotulo: 'Qual dia?',
  tipo: 'SELECAO_UNICA',
  disponibilidade: 'INDISPONIVEL_POR_ANONIMATO',
} satisfies Extract<ResultadosColeta, { modalidade: 'ANONIMA' }>['perguntas'][number];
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

class CanalTeste extends EventTarget {
  private static readonly canais = new Set<CanalTeste>();

  constructor(readonly name: string) {
    super();
    CanalTeste.canais.add(this);
  }

  postMessage(data: unknown): void {
    for (const canal of CanalTeste.canais) {
      if (canal !== this && canal.name === this.name) {
        canal.dispatchEvent(new MessageEvent('message', { data }));
      }
    }
  }

  close(): void {
    CanalTeste.canais.delete(this);
  }
}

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
    vi.stubGlobal('BroadcastChannel', CanalTeste);
    window.sessionStorage.removeItem('forms:tentativa-entrada');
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
    vi.unstubAllGlobals();
    window.sessionStorage.removeItem('forms:tentativa-entrada');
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
      item: { coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ENCERRADA' },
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
      expect(links).toHaveLength(destino === 'minhas-coletas' ? 2 : 1);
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
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(`/entrar?destino=${destino}`);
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
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(`/entrar?destino=${destino}`);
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
      await fixture.whenStable();
      expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
      expect(pagina.querySelector('[role="alert"]')).toBeNull();
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne(api).flush([]);
      await fixture.whenStable();
      expect(pagina.querySelector('[role="status"]')?.textContent).toBe(vazio);
      expect(pagina.querySelector('[role="alert"]')).toBeNull();
    });
  });

  it('shows participation states and separate native actions only where available', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http.expectOne('/api/coletas').flush([
      { coletaId: 'materiais', finalidade: 'Materiais', estadoParticipacao: 'EM_PREPARACAO' },
      { coletaId: 'horario', finalidade: 'Horário', estadoParticipacao: 'ABERTA' },
      { coletaId: 'equipamentos', finalidade: 'Equipamentos', estadoParticipacao: 'ENCERRADA' },
    ]);
    await fixture.whenStable();

    const itens = [...pagina.querySelectorAll('li')];
    expect(itens.map((item) => item.querySelector('h2')?.textContent)).toEqual([
      'Materiais',
      'Horário',
      'Equipamentos',
    ]);
    expect(itens.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'Em preparação',
      'Aberta',
      'Encerrada',
    ]);
    expect(
      itens.map((item) =>
        [...item.querySelectorAll<HTMLAnchorElement>('a[href]')].map((link) => [
          link.textContent.trim(),
          new URL(link.href).pathname,
        ]),
      ),
    ).toEqual([
      [
        ['Administrar: Materiais', '/minhas-coletas/materiais/administracao'],
        ['Consultar configuração: Materiais', '/minhas-coletas/materiais/configuracao'],
      ],
      [
        ['Administrar: Horário', '/minhas-coletas/horario/administracao'],
        ['Consultar configuração: Horário', '/minhas-coletas/horario/configuracao'],
      ],
      [
        ['Administrar: Equipamentos', '/minhas-coletas/equipamentos/administracao'],
        ['Consultar resultados: Equipamentos', '/minhas-coletas/equipamentos/resultados'],
      ],
    ]);
    http.expectNone(() => true);

    itens[2].querySelector<HTMLAnchorElement>('a[href$="/resultados"]')?.click();
    await fixture.whenStable();
    expect(window.location.pathname).toBe('/minhas-coletas/equipamentos/resultados');
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    const titulo = pagina.querySelector('h1');
    expect(titulo?.textContent).toBe('Resultados da Coleta');
    expect(document.activeElement).toBe(titulo);
    const consulta = http.expectOne({
      method: 'GET',
      url: '/api/coletas/equipamentos/resultados-encerrados',
    });
    expect(consulta.request.headers.has('Authorization')).toBe(false);
    expect(consulta.request.cache).toBe('no-store');
    consulta.flush({ modalidade: 'ANONIMA', perguntas: [] });
    await fixture.whenStable();
    http.expectNone(() => true);
  });

  it('cancels results reads on collection changes and when leaving the page', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    const router = TestBed.inject(Router);
    const anterior = http.expectOne(apiResultados);

    await router.navigateByUrl('/minhas-coletas/outra/resultados');
    await fixture.whenStable();
    expect(anterior.cancelled).toBe(true);
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    http.expectOne('/api/coletas/outra/resultados-encerrados').flush({
      modalidade: 'ANONIMA',
      perguntas: [{ ...perguntaProtegida, rotulo: 'Pergunta da outra Coleta' }],
    });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Pergunta da outra Coleta');

    await router.navigateByUrl(rotaResultados);
    await fixture.whenStable();
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    expect(pagina.textContent).not.toContain('Pergunta da outra Coleta');
    const atual = http.expectOne(apiResultados);
    const voltar = pagina.querySelector('a');
    expect(voltar?.pathname).toBe('/minhas-coletas');
    voltar?.click();
    await fixture.whenStable();
    expect(atual.cancelled).toBe(true);
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http.expectOne('/api/coletas').flush([]);
    await fixture.whenStable();
    expect(pagina.querySelector('h1')?.textContent).toBe('Minhas Coletas');
  });

  it('shows only submitted fields under their form and preserves identified distribution counts', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    const segundaResposta = {
      ...resultadosIdentificados.respostas[0],
      respostaId: 'resposta-2',
      formularioId: 'form-outro',
      tituloFormulario: 'Equipamentos',
      campos: [{ campoId: 'cor', rotulo: 'Qual cor?', tipo: 'TEXTO_CURTO', valor: 'Verde' }],
    };
    http.expectOne(apiResultados).flush({
      ...resultadosIdentificados,
      respostas: [...resultadosIdentificados.respostas, segundaResposta],
    });
    await fixture.whenStable();

    const individuais = pagina.querySelector('[aria-labelledby="respostas-individuais"]');
    const submissoes = individuais?.querySelectorAll('ol > li');
    expect(submissoes).toHaveLength(2);
    expect(submissoes?.[0].querySelector('h3')?.textContent?.trim()).toBe('Materiais da equipe');
    expect(submissoes?.[0].textContent).toContain('E-mail do convite: convite@example.test');
    expect(individuais?.textContent).toContain('não confirma quem respondeu');
    const texto = submissoes?.[0].querySelector('dd p');
    expect(texto?.textContent).toBe('No dia a dia.\n<b>Para anotar ideias.</b>');
    expect(texto?.classList.contains('whitespace-pre-wrap')).toBe(true);
    expect(texto?.querySelector('b')).toBeNull();
    expect(
      Array.from(submissoes?.[0].querySelectorAll('dd li') ?? [], (li) => li.textContent?.trim()),
    ).toEqual(['Caderno', 'Caneta']);
    expect(submissoes?.[1].querySelector('h3')?.textContent?.trim()).toBe('Equipamentos');
    expect(submissoes?.[1].textContent).toMatch(/Qual cor\?\s*Verde/);

    const distribuicoes = pagina.querySelector('[aria-labelledby="distribuicoes"]');
    expect(distribuicoes?.textContent).toContain('O que prefere?');
    expect(distribuicoes?.textContent).toContain('Materiais da equipe');
    expect(Array.from(distribuicoes?.querySelectorAll('dd') ?? [], (dd) => dd.textContent)).toEqual(
      ['1', '1', '0'],
    );
    expect(distribuicoes?.textContent).toMatch(/Pasta:\s*0/);
    http.expectNone(() => true);
  });

  it('shows published anonymous counts and only a protection message for a protected question', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(apiResultados).flush({
      modalidade: 'ANONIMA',
      respostas: resultadosIdentificados.respostas,
      totalSubmissoes: 17,
      perguntas: [
        {
          ...perguntaProtegida,
          campoId: 'horario',
          rotulo: 'Qual horário?',
          disponibilidade: 'DISPONIVEL',
          opcoes: [
            { opcaoId: 'manha', rotulo: 'Manhã', classificacao: 'COMUM', quantidade: 8 },
            { opcaoId: 'tarde', rotulo: 'Tarde', classificacao: 'COMUM', quantidade: 9 },
          ],
        },
        {
          ...perguntaProtegida,
          opcoes: [{ opcaoId: 'segunda', rotulo: 'Segunda', quantidade: 3 }],
        },
      ],
    });
    await fixture.whenStable();

    const distribuicoes = pagina.querySelector('[aria-labelledby="distribuicoes"]');
    const perguntas = distribuicoes?.querySelectorAll('ul > li');
    expect(perguntas).toHaveLength(2);
    expect(perguntas?.[0].textContent).toMatch(/Qual horário\?.*Manhã:\s*8.*Tarde:\s*9/s);
    expect(perguntas?.[1].textContent).toContain('Qual dia?');
    expect(perguntas?.[1].textContent).toContain('indisponível por proteção do anonimato');
    expect(perguntas?.[1].querySelector('dl')).toBeNull();
    expect(pagina.querySelector('[aria-labelledby="respostas-individuais"]')).toBeNull();
    expect(pagina.textContent).not.toMatch(/Segunda|convite@example\.test|anotar ideias|17/);
    http.expectNone(() => true);
  });

  it('announces no responses only for an empty identified response list and preserves counts', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(apiResultados).flush({
      ...resultadosIdentificados,
      respostas: [],
      perguntas: resultadosIdentificados.perguntas.map((pergunta) => ({
        ...pergunta,
        opcoes: pergunta.opcoes.map((opcao) => ({ ...opcao, quantidade: 0 })),
      })),
    });
    await fixture.whenStable();

    expect(pagina.querySelector('[role="status"]')?.textContent).toBe('Nenhuma resposta recebida.');
    expect(pagina.querySelector('[role="alert"]')).toBeNull();
    expect(pagina.textContent).toMatch(/Caderno:\s*0/);
  });

  it('keeps a submitted form without filled fields as an individual response', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(apiResultados).flush({
      ...resultadosIdentificados,
      respostas: [{ ...resultadosIdentificados.respostas[0], campos: [] }],
    });
    await fixture.whenStable();

    const resposta = pagina.querySelector('[aria-labelledby="respostas-individuais"] ol li');
    expect(resposta?.textContent).toContain('Materiais da equipe');
    expect(resposta?.textContent).toContain('Formulário submetido sem valores preenchidos.');
    expect(pagina.textContent).not.toContain('Nenhuma resposta recebida');
  });

  it.each([
    {
      perguntas: [perguntaProtegida],
      mensagem: 'Distribuição indisponível por proteção do anonimato.',
    },
    { perguntas: [], mensagem: 'Nenhuma distribuição disponível.' },
  ])(
    'does not infer submissions for anonymous results: $mensagem',
    async ({ perguntas, mensagem }) => {
      const fixture = await abrirPagina(rotaResultados);
      const pagina: HTMLElement = fixture.nativeElement;
      http.expectOne(apiResultados).flush({ modalidade: 'ANONIMA', perguntas });
      await fixture.whenStable();

      expect(pagina.querySelector('[aria-labelledby="distribuicoes"]')?.textContent).toContain(
        mensagem,
      );
      expect(pagina.querySelector('[aria-labelledby="respostas-individuais"]')).toBeNull();
      expect(pagina.textContent).not.toContain('Nenhuma resposta recebida');
    },
  );

  it('offers account sign-in on a direct 401 without redirecting or using link credentials', async () => {
    const meta = document.createElement('meta');
    meta.name = 'forms-api-base-url';
    meta.content = 'https://api.example.test';
    document.head.prepend(meta);
    try {
      const fixture = await abrirPagina(`${rotaResultados}#credencial-de-link`);
      const pagina: HTMLElement = fixture.nativeElement;
      const consulta = http.expectOne({ method: 'GET', url: apiResultados });
      expect(consulta.request.headers.has('Authorization')).toBe(false);
      consulta.flush(resultadosIdentificados, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();

      const entrada = [...pagina.querySelectorAll('a')].find(
        (link) => link.textContent.trim() === 'Entrar com Google',
      );
      expect(entrada?.getAttribute('href')).toBe('/entrar?destino=minhas-coletas');
      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain('Entre com Google');
      expect(window.location.pathname).toBe(rotaResultados);
      expect(pagina.querySelector('h2, button')).toBeNull();
      expect(pagina.textContent).not.toContain('convite@example.test');
      http.expectNone(() => true);
    } finally {
      meta.remove();
    }
  });

  it('clears displayed results and cancels pending reads when the account session changes', async () => {
    const fixture = await abrirPagina(rotaResultados);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(apiResultados).flush(resultadosIdentificados);
    await fixture.whenStable();
    expect(pagina.textContent).toContain('convite@example.test');

    const outraAba = new BroadcastChannel('forms-sessao');
    try {
      outraAba.postMessage('sessao-alterada');
      const anterior = http.expectOne(apiResultados);
      await fixture.whenStable();
      expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
      expect(pagina.querySelector('h2')).toBeNull();
      expect(pagina.textContent).not.toContain('convite@example.test');

      outraAba.postMessage('sessao-alterada');
      expect(anterior.cancelled).toBe(true);
      http.expectOne(apiResultados).flush({}, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain('Entre com Google');
      expect(pagina.textContent).not.toContain('convite@example.test');
    } finally {
      outraAba.close();
    }
  });

  it.each([
    { status: 400, id: 'id-malformado' },
    { status: 404, id: 'coleta-teste' },
  ])('shows the same generic results unavailability on $status', async ({ status, id }) => {
    const fixture = await abrirPagina(`/minhas-coletas/${id}/resultados`);
    const pagina: HTMLElement = fixture.nativeElement;
    http
      .expectOne(`/api/coletas/${id}/resultados-encerrados`)
      .flush({ mensagem: `Diagnóstico da API: ${id}` }, { status, statusText: 'Falha' });
    await fixture.whenStable();

    expect(pagina.querySelector('[role="alert"]')?.textContent).toBe(
      'Estes resultados estão indisponíveis.',
    );
    expect(pagina.textContent).not.toContain(id);
    expect(pagina.querySelector('h2, button')).toBeNull();
    expect(pagina.querySelector('a')?.pathname).toBe('/minhas-coletas');
    http.expectNone(() => true);
  });

  it.each([0, 500, 503])(
    'distinguishes a results failure from an empty result and retries (%s)',
    async (status) => {
      const fixture = await abrirPagina(rotaResultados);
      const pagina: HTMLElement = fixture.nativeElement;
      const consulta = http.expectOne(apiResultados);
      if (status === 0) consulta.error(new ProgressEvent('error'));
      else consulta.flush({ mensagem: 'Diagnóstico da API' }, { status, statusText: 'Falha' });
      await fixture.whenStable();

      expect(pagina.querySelector('[role="alert"]')?.textContent).toBe(
        'Não foi possível carregar os resultados.',
      );
      expect(pagina.textContent).not.toMatch(
        /Diagnóstico da API|Nenhuma resposta|Nenhuma distribuição/,
      );
      expect(pagina.querySelector('h2')).toBeNull();
      http.expectNone(() => true);

      const botao = pagina.querySelector('button');
      expect(botao?.textContent.trim()).toBe('Tentar novamente');
      botao?.click();
      await fixture.whenStable();
      expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
      expect(pagina.querySelector('[role="alert"]')).toBeNull();
      http.expectOne(apiResultados).flush(resultadosIdentificados);
      await fixture.whenStable();
      expect(pagina.textContent).toContain('convite@example.test');
      expect(pagina.querySelector('button, [role="alert"]')).toBeNull();
      http.expectNone(() => true);
    },
  );

  it('keeps a results conflict on the same page and refreshes the list on return', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ENCERRADA' }]);
    await fixture.whenStable();
    pagina.querySelector<HTMLAnchorElement>('li a[href$="/resultados"]')?.click();
    await fixture.whenStable();
    http
      .expectOne(apiResultados)
      .flush(resultadosIdentificados, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(window.location.pathname).toBe(rotaResultados);
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain('estado atual da Coleta');
    expect(pagina.querySelector('h2, button')).toBeNull();
    expect(pagina.textContent).not.toContain('convite@example.test');
    http.expectNone(() => true);

    pagina.querySelector('a')?.click();
    await fixture.whenStable();
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ABERTA' }]);
    await fixture.whenStable();
    expect(pagina.querySelector('li p')?.textContent).toBe('Aberta');
    const configuracao = pagina.querySelector<HTMLAnchorElement>('li a[href$="/configuracao"]');
    expect(configuracao?.pathname).toBe(rotaConfiguracao);
    configuracao?.click();
    await fixture.whenStable();
    http
      .expectOne(apiConfiguracao)
      .flush({ ...configuracaoPreparada, estadoParticipacao: 'ABERTA' });
    await fixture.whenStable();
    expect(pagina.querySelector('h1')?.textContent).toBe('Configuração da Coleta');
    http.expectNone(() => true);
  });

  it('reloads the list after visiting administration and uses the updated state from the API', async () => {
    const id = '79d35a12-018f-4c75-97de-8501d75b1983';
    const fixture = await abrirPagina('/minhas-coletas');
    const pagina: HTMLElement = fixture.nativeElement;
    const router = TestBed.inject(Router);
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: id, finalidade, estadoParticipacao: 'ABERTA' }]);
    await fixture.whenStable();
    expect(pagina.querySelector('li p')?.textContent).toBe('Aberta');
    expect(pagina.querySelector(`a[href$="/configuracao"]`)).not.toBeNull();

    await router.navigateByUrl(`/minhas-coletas/${id}/administracao`);
    await fixture.whenStable();
    http
      .expectOne(`/api/coletas/${id}/administracao/distribuicao`)
      .flush({ mensagem: 'Indisponível' }, { status: 503, statusText: 'Unavailable' });
    await router.navigateByUrl('/minhas-coletas');
    await fixture.whenStable();
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    expect(pagina.querySelector('li')).toBeNull();
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: id, finalidade, estadoParticipacao: 'ENCERRADA' }]);
    await fixture.whenStable();
    expect(pagina.querySelector('li p')?.textContent).toBe('Encerrada');
    expect(pagina.querySelector('li a')?.textContent.trim()).toBe(`Administrar: ${finalidade}`);
    expect(pagina.querySelector(`a[href$="/configuracao"]`)).toBeNull();
  });

  it('opens a prepared collection from the list and reads its configuration in API order', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'EM_PREPARACAO' }]);
    await fixture.whenStable();
    pagina.querySelector<HTMLAnchorElement>('a[href$="/configuracao"]')?.click();
    await fixture.whenStable();
    expect(window.location.pathname).toBe(rotaConfiguracao);
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    const titulo = pagina.querySelector('h1');
    expect(titulo?.textContent).toBe('Configuração da Coleta');
    expect(document.activeElement).toBe(titulo);

    const consulta = http.expectOne({ method: 'GET', url: apiConfiguracao });
    expect(consulta.request.headers.has('Authorization')).toBe(false);
    consulta.flush(configuracaoPreparada);
    await fixture.whenStable();
    expect(pagina.textContent).toContain(finalidade);
    expect(pagina.textContent).toContain('Em preparação');
    expect(pagina.textContent).toContain('Anônima');
    expect(pagina.querySelector('time')?.textContent).toContain(
      '31/12/2030 às 18:45:00 (UTC-03:00)',
    );
    expect(pagina.querySelector('time')?.getAttribute('datetime')).toBe(
      configuracaoPreparada.prazoParticipacao,
    );
    expect([...pagina.querySelectorAll('h3')].map((titulo) => titulo.textContent.trim())).toEqual([
      'Materiais',
      'Formulário 2',
    ]);
    expect(pagina.textContent).toContain('Diga o que está faltando.');
    expect(
      [...pagina.querySelectorAll('h4')].map((pergunta) => pergunta.textContent.trim()),
    ).toEqual(['O que precisamos comprar?', 'Qual a cor?', 'Observações']);
    const pergunta = pagina.querySelector('h4')?.parentElement;
    expect(pergunta?.textContent).toContain('Seleção múltipla · Obrigatória');
    expect(pergunta?.textContent).toContain('Caixas de seleção');
    expect(pergunta?.textContent).toContain('Mínimo de seleções: 1');
    expect(pergunta?.textContent).toContain('Máximo de seleções: 2');
    expect(
      Array.from(pergunta?.querySelectorAll('ul li') ?? [], (opcao) => opcao.textContent.trim()),
    ).toEqual(['Papel', 'Caneta']);
    expect(pagina.textContent).toContain('Texto curto · Opcional');
    expect(
      [...pagina.querySelectorAll('[aria-labelledby="destinatarios-configurados"] li')].map(
        (item) => item.textContent?.trim(),
      ),
    ).toEqual(configuracaoPreparada.destinatarios);
    expect(
      pagina.querySelector('form, input, textarea, select, button, [contenteditable]'),
    ).toBeNull();
  });

  it('shows the embedded on-demand options of an identified open collection and no participation data', async () => {
    const fixture = await abrirPagina(rotaConfiguracao);
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(apiConfiguracao).flush({
      ...configuracaoPreparada,
      estadoParticipacao: 'ABERTA',
      modalidade: 'IDENTIFICADA',
      prazoParticipacao: null,
      destinatarios: [],
      formularios: [
        {
          formularioId: 'form-departamento',
          versaoId: 'versao-historica',
          formularioConcluido: true,
          campos: [
            {
              id: 'departamento',
              rotulo: 'Departamento',
              tipo: 'SELECAO_UNICA',
              obrigatorio: true,
              ordem: 1,
              apresentacao: 'COMBOBOX',
              disponibilizacao: 'SOB_DEMANDA',
              opcoes: [
                { id: 'compras', rotulo: 'Compras', classificacao: 'COMUM' },
                { id: 'incerto', rotulo: 'Desconhecido', classificacao: 'NAO_SEI' },
              ],
            },
          ],
        },
      ],
      respostas: ['Resposta que não deve aparecer'],
      participacaoCompleta: true,
    });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Aberta');
    expect(pagina.textContent).toContain('Identificada');
    expect(pagina.textContent).toContain('Sob demanda');
    expect(pagina.textContent).toContain('Compras');
    expect(pagina.textContent).toMatch(/Desconhecido\s*\(Não sei\)/);
    expect(pagina.textContent).not.toContain('Resposta que não deve aparecer');
    expect(pagina.querySelector('form, input, textarea, select, button')).toBeNull();
    expect([...pagina.querySelectorAll('a')].map((link) => link.textContent.trim())).toEqual([
      'Voltar para Minhas Coletas',
    ]);
    expect(pagina.querySelector('time')).toBeNull();
    expect(pagina.textContent).not.toContain('Prazo de participação');
    expect(pagina.querySelector('[role="status"]')?.textContent).toBe(
      'Nenhum destinatário cadastrado.',
    );
    http.expectNone(() => true);
  });

  it('clears the detail and cancels superseded reads on route and session changes', async () => {
    const fixture = await abrirPagina(rotaConfiguracao);
    const pagina: HTMLElement = fixture.nativeElement;
    const router = TestBed.inject(Router);
    const primeiraConsulta = http.expectOne(apiConfiguracao);
    const apiOutra = '/api/coletas/outra/configuracao';
    await router.navigateByUrl('/minhas-coletas/outra/configuracao');
    expect(primeiraConsulta.cancelled).toBe(true);
    http
      .expectOne(apiOutra)
      .flush({ ...configuracaoPreparada, finalidade: 'Coleta da outra rota' });
    await fixture.whenStable();
    expect(pagina.textContent).toContain('Coleta da outra rota');

    const outraAba = new BroadcastChannel('forms-sessao');
    try {
      outraAba.postMessage('sessao-alterada');
      const consultaAnterior = http.expectOne(apiOutra);
      await fixture.whenStable();
      expect(pagina.textContent).not.toContain('Coleta da outra rota');
      expect(pagina.textContent).not.toContain(configuracaoPreparada.destinatarios[0]);
      expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
      outraAba.postMessage('sessao-alterada');
      expect(consultaAnterior.cancelled).toBe(true);
      http.expectOne(apiOutra).flush({
        ...configuracaoPreparada,
        finalidade: 'Coleta da sessão atual',
        destinatarios: [],
      });
      await fixture.whenStable();
      expect(pagina.textContent).toContain('Coleta da sessão atual');
      expect(pagina.textContent).not.toContain(configuracaoPreparada.destinatarios[0]);
    } finally {
      outraAba.close();
    }
  });

  it('removes protected detail on 401 and checks the session before reloading only the list after sign-in', async () => {
    const meta = document.createElement('meta');
    meta.name = 'forms-api-base-url';
    meta.content = 'https://api.example.test';
    document.head.prepend(meta);
    const outraAba = new BroadcastChannel('forms-sessao');
    try {
      const fixture = await abrirPagina(`${rotaConfiguracao}#credencial-de-link`);
      const pagina: HTMLElement = fixture.nativeElement;
      const router = TestBed.inject(Router);
      const consulta = http.expectOne({ method: 'GET', url: apiConfiguracao });
      expect(consulta.request.headers.has('Authorization')).toBe(false);
      consulta.flush(configuracaoPreparada);
      await fixture.whenStable();
      expect(pagina.textContent).toContain(finalidade);

      outraAba.postMessage('sessao-alterada');
      http
        .expectOne(apiConfiguracao)
        .flush({ mensagem: 'Diagnóstico da API' }, { status: 401, statusText: 'Unauthorized' });
      await fixture.whenStable();
      const entrada = [...pagina.querySelectorAll('a')].find(
        (link) => link.textContent.trim() === 'Entrar com Google',
      );
      expect(entrada?.getAttribute('href')).toBe('/entrar?destino=minhas-coletas');
      expect(window.location.pathname).toBe(rotaConfiguracao);
      expect(pagina.textContent).not.toContain(finalidade);
      expect(pagina.textContent).not.toContain(configuracaoPreparada.destinatarios[0]);
      expect(pagina.textContent).not.toContain('Diagnóstico da API');
      http.expectNone(() => true);

      await router.navigateByUrl('/minhas-coletas?entrada=nao-concluida');
      http.expectOne(rotaSessao).flush({ autenticada: false });
      await fixture.whenStable();
      expect(pagina.querySelector('[role="alert"]')?.textContent).toContain('entrada');
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe(
        '/entrar?destino=minhas-coletas',
      );
      http.expectNone(() => true);

      await router.navigateByUrl('/minhas-coletas');
      http.expectNone('/api/coletas');
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http
        .expectOne('/api/coletas')
        .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ABERTA' }]);
      await fixture.whenStable();
      expect(window.location.pathname).toBe('/minhas-coletas');
      expect(pagina.querySelector('h1')?.textContent).toBe('Minhas Coletas');
      expect(pagina.querySelector('li')?.textContent).toContain(finalidade);
      http.expectNone(() => true);
    } finally {
      outraAba.close();
      meta.remove();
    }
  });

  it.each([
    { status: 404, statusText: 'Not Found', id: 'coleta-teste' },
    { status: 400, statusText: 'Bad Request', id: 'id-malformado' },
  ])('reports generic detail unavailability on $status', async ({ status, statusText, id }) => {
    const fixture = await abrirPagina(`/minhas-coletas/${id}/configuracao`);
    const pagina: HTMLElement = fixture.nativeElement;
    http
      .expectOne(`/api/coletas/${id}/configuracao`)
      .flush({ mensagem: id }, { status, statusText });
    await fixture.whenStable();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toBe(
      'Esta configuração está indisponível.',
    );
    expect(pagina.textContent).not.toContain(id);
    expect(pagina.querySelector('h2, button')).toBeNull();
    expect(new URL(pagina.querySelector<HTMLAnchorElement>('a')?.href ?? '').pathname).toBe(
      '/minhas-coletas',
    );
    http.expectNone(() => true);
  });

  it.each([0, 500, 503])('allows retry after a detail read failure (%s)', async (status) => {
    const fixture = await abrirPagina(rotaConfiguracao);
    const pagina: HTMLElement = fixture.nativeElement;
    const consulta = http.expectOne(apiConfiguracao);
    if (status === 0) consulta.error(new ProgressEvent('error'));
    else consulta.flush({ mensagem: 'Diagnóstico da API' }, { status, statusText: 'Falha' });
    await fixture.whenStable();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toBe(
      'Não foi possível carregar a configuração.',
    );
    expect(pagina.textContent).not.toContain('Diagnóstico da API');
    expect(pagina.textContent).not.toContain('Nenhum destinatário cadastrado.');
    expect(pagina.querySelector('h2')).toBeNull();

    const botao = pagina.querySelector('button');
    expect(botao?.textContent.trim()).toBe('Tentar novamente');
    botao?.click();
    await fixture.whenStable();
    expect(pagina.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    expect(pagina.querySelector('[role="alert"]')).toBeNull();
    http.expectOne(apiConfiguracao).flush(configuracaoPreparada);
    await fixture.whenStable();
    expect(pagina.textContent).toContain(finalidade);
    expect(pagina.querySelector('button')).toBeNull();
  });

  it('returns to a fresh list without exposing configuration or results when the collection has closed', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    const pagina: HTMLElement = fixture.nativeElement;
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ABERTA' }]);
    await fixture.whenStable();
    pagina.querySelector<HTMLAnchorElement>('a[href$="/configuracao"]')?.click();
    await fixture.whenStable();
    http
      .expectOne(apiConfiguracao)
      .flush({ mensagem: 'Diagnóstico da API' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
      'não está mais disponível no estado atual da Coleta',
    );
    expect(pagina.textContent).not.toContain(finalidade);
    expect(pagina.querySelectorAll('a')).toHaveLength(1);
    http.expectNone(() => true);

    pagina.querySelector('a')?.click();
    await fixture.whenStable();
    http.expectOne(rotaSessao).flush({ autenticada: true });
    http
      .expectOne('/api/coletas')
      .flush([{ coletaId: 'coleta-teste', finalidade, estadoParticipacao: 'ENCERRADA' }]);
    await fixture.whenStable();
    expect(pagina.querySelector('li')?.textContent).toContain('Encerrada');
    expect(pagina.querySelector('li a')?.textContent.trim()).toBe(`Administrar: ${finalidade}`);
    expect(pagina.querySelector('li a[href$="/resultados"]')?.textContent?.trim()).toBe(
      `Consultar resultados: ${finalidade}`,
    );
  });

  const retornos: { destino: DestinoEntrada; rota: string; api?: string }[] = [
    { destino: 'nova-coleta', rota: rotaNovaColeta },
    { destino: 'minhas-coletas', rota: '/minhas-coletas', api: '/api/coletas' },
    { destino: 'convites-recebidos', rota: '/convites-recebidos', api: '/api/convites-recebidos' },
  ];

  it.each([
    ['/entrar', 'nova-coleta'],
    ['/entrar?destino=minhas-coletas', 'minhas-coletas'],
    ['/entrar?destino=convites-recebidos', 'convites-recebidos'],
    ['/entrar?destino=https%3A%2F%2Fexterno.example.test', 'nova-coleta'],
  ])('prepares the Google entry in the tab opening %s', async (rota, destino) => {
    const preparar = vi
      .spyOn(TestBed.inject(SessaoService), 'prepararEntrada')
      .mockReturnValue('#redirecionamento');
    try {
      await abrirPagina(rota);
      expect(preparar).toHaveBeenCalledExactlyOnceWith(destino);
      expect(window.location.hash).toBe('#redirecionamento');
      http.expectNone(() => true);
    } finally {
      preparar.mockRestore();
    }
  });

  it.each(retornos)(
    'announces a correlated Google return at $rota once',
    async ({ destino, rota, api }) => {
      const outraAba = new BroadcastChannel('forms-sessao');
      const receber = vi.fn();
      outraAba.addEventListener('message', receber);
      try {
        const entradaApi = TestBed.inject(SessaoService).prepararEntrada(destino);
        expect(entradaApi).toBe(
          destino === 'nova-coleta'
            ? `${rotaSessao}/entrar`
            : `${rotaSessao}/entrar?destino=${destino}`,
        );
        const fixture = await abrirPagina(rota);
        const verificacao = http.expectOne(rotaSessao);
        expect(receber).not.toHaveBeenCalled();
        verificacao.flush({ autenticada: true });
        if (api) http.expectOne(api).flush([]);
        await fixture.whenStable();
        expect(receber).toHaveBeenCalledTimes(1);
        expect(receber.mock.calls[0][0].data).toBe('sessao-alterada');
        const recarga = createEnvironmentInjector(
          [SessaoService],
          TestBed.inject(EnvironmentInjector),
        );
        try {
          recarga.get(SessaoService).consultarRetorno(destino, false).subscribe();
          http.expectOne(rotaSessao).flush({ autenticada: true });
          expect(receber).toHaveBeenCalledTimes(1);
        } finally {
          recarga.destroy();
        }
      } finally {
        outraAba.close();
      }
    },
  );

  it.each(retornos)(
    'does not announce opening $rota with an existing session and no login attempt',
    async ({ rota, api }) => {
      const outraAba = new BroadcastChannel('forms-sessao');
      const receber = vi.fn();
      outraAba.addEventListener('message', receber);
      try {
        const fixture = await abrirPagina(rota);
        http.expectOne(rotaSessao).flush({ autenticada: true });
        if (api) http.expectOne(api).flush([]);
        await fixture.whenStable();
        expect(receber).not.toHaveBeenCalled();
      } finally {
        outraAba.close();
      }
    },
  );

  it('does not announce a reload with an existing session even if an attempt was left pending', async () => {
    const outraAba = new BroadcastChannel('forms-sessao');
    const receber = vi.fn();
    outraAba.addEventListener('message', receber);
    const original = Object.getOwnPropertyDescriptor(window.performance, 'getEntriesByType');
    Object.defineProperty(window.performance, 'getEntriesByType', {
      configurable: true,
      value: () => [{ type: 'reload' }],
    });
    try {
      TestBed.inject(SessaoService).prepararEntrada('minhas-coletas');
      const fixture = await abrirPagina('/minhas-coletas');
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne('/api/coletas').flush([]);
      await fixture.whenStable();
      expect(receber).not.toHaveBeenCalled();
    } finally {
      if (original) Object.defineProperty(window.performance, 'getEntriesByType', original);
      else Reflect.deleteProperty(window.performance, 'getEntriesByType');
      outraAba.close();
    }
  });

  it('does not associate a session check with an attempt for a different destination', async () => {
    const outraAba = new BroadcastChannel('forms-sessao');
    const receber = vi.fn();
    outraAba.addEventListener('message', receber);
    try {
      TestBed.inject(SessaoService).prepararEntrada('minhas-coletas');
      const fixture = await abrirPagina('/convites-recebidos');
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne('/api/convites-recebidos').flush([]);
      await fixture.whenStable();
      expect(receber).not.toHaveBeenCalled();
    } finally {
      outraAba.close();
    }
  });

  it('does not notify other tabs of an unsuccessful return even if an older session is active', async () => {
    const outraAba = new BroadcastChannel('forms-sessao');
    const receber = vi.fn();
    outraAba.addEventListener('message', receber);
    try {
      TestBed.inject(SessaoService).prepararEntrada('convites-recebidos');
      const fixture = await abrirPagina('/convites-recebidos?entrada=nao-concluida');
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http.expectOne('/api/convites-recebidos').flush([]);
      await fixture.whenStable();
      expect(receber).not.toHaveBeenCalled();
    } finally {
      outraAba.close();
    }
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
      expect(pagina.querySelector('a')?.getAttribute('href')).toBe('/entrar');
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

  it('omits the optional choice when the selected draft option is cleared', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush({
      ...rascunhoRecebido,
      respostas: [
        ...rascunhoRecebido.respostas,
        { campoId: 'campo-opcoes', opcaoIds: ['suporte'] },
      ],
    });
    recebida('GET', `${formularioRecebido}/campos/campo-opcoes/opcoes`).flush([
      { id: 'suporte', rotulo: 'Suporte', classificacao: 'COMUM' },
    ]);
    await fixture.whenStable();
    const seletor = pagina.querySelector('select');
    if (!seletor) throw new Error('Seletor não encontrado');
    expect(seletor.value).toBe('suporte');
    seletor.value = '';
    seletor.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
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
    const seletorAtual = pagina.querySelector('select');
    expect(seletorAtual?.value).toBe('');
    expect(pagina.textContent).toContain('Rascunho salvo');
  });

  it('preserves unsaved participation and pending reads when another tab opens with the same session', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    recebida('GET', `${formularioRecebido}/rascunho`).flush(rascunhoRecebido);
    await fixture.whenStable();
    const campo = pagina.querySelector('input');
    if (!campo) throw new Error('Campo de resposta não encontrado');
    campo.value = 'Edição ainda não salva';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    pagina.querySelector('select')?.dispatchEvent(new Event('focus'));
    const opcoes = recebida('GET', `${formularioRecebido}/campos/campo-opcoes/opcoes`);
    const outraAba = createEnvironmentInjector(
      [SessaoService],
      TestBed.inject(EnvironmentInjector),
    );
    try {
      outraAba.get(SessaoService).consultarRetorno('minhas-coletas', false).subscribe();
      http.expectOne(rotaSessao).flush({ autenticada: true });
      expect(opcoes.cancelled).toBe(false);
      opcoes.flush([{ id: 'suporte', rotulo: 'Suporte', classificacao: 'COMUM' }]);
      await fixture.whenStable();
      expect(pagina.querySelector('input')?.value).toBe('Edição ainda não salva');
      expect(pagina.querySelector('select')?.textContent).toContain('Suporte');
    } finally {
      outraAba.destroy();
    }
  });

  it('clears a received invitation and cancels its draft read when another tab signs in', async () => {
    const fixture = await abrirConviteRecebido();
    const pagina: HTMLElement = fixture.nativeElement;
    const leituraAntiga = recebida('GET', `${formularioRecebido}/rascunho`);
    await fixture.whenStable();
    expect(pagina.textContent).toContain(finalidade);
    const outraAba = createEnvironmentInjector(
      [SessaoService],
      TestBed.inject(EnvironmentInjector),
    );
    try {
      const sessaoDaOutraAba = outraAba.get(SessaoService);
      sessaoDaOutraAba.prepararEntrada('convites-recebidos');
      sessaoDaOutraAba.consultarRetorno('convites-recebidos', false).subscribe();
      http.expectOne(rotaSessao).flush({ autenticada: true });
      expect(leituraAntiga.cancelled).toBe(true);
      const novaLeitura = recebida('GET', formulariosRecebidos);
      await fixture.whenStable();
      expect(pagina.textContent).not.toContain(finalidade);
      novaLeitura.flush({}, { status: 404, statusText: 'Not Found' });
      await fixture.whenStable();
      expect(pagina.textContent).toContain('Este convite não está disponível');
    } finally {
      outraAba.destroy();
    }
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
      '/entrar?destino=convites-recebidos',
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

  it('replaces a pending list read with the new account and does not echo a login signal', async () => {
    const fixture = await abrirPagina('/minhas-coletas');
    const sessaoAnterior = http.expectOne(rotaSessao);
    const outraAba = new BroadcastChannel('forms-sessao');
    const receber = vi.fn();
    outraAba.addEventListener('message', receber);
    try {
      outraAba.postMessage('sessao-alterada');
      expect(sessaoAnterior.cancelled).toBe(true);
      http.expectOne(rotaSessao).flush({ autenticada: true });
      const listaAnterior = http.expectOne('/api/coletas');
      outraAba.postMessage('sessao-alterada');
      expect(listaAnterior.cancelled).toBe(true);
      http.expectOne(rotaSessao).flush({ autenticada: true });
      http
        .expectOne('/api/coletas')
        .flush([
          { coletaId: 'nova', finalidade: 'Coleta de outra conta', estadoParticipacao: 'ABERTA' },
        ]);
      await fixture.whenStable();
      const pagina: HTMLElement = fixture.nativeElement;
      expect(pagina.querySelector('li')?.textContent).toContain('Coleta de outra conta');
      expect(receber).not.toHaveBeenCalled();
    } finally {
      outraAba.close();
    }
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
