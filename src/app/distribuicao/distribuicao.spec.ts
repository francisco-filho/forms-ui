import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { Distribuicao } from './distribuicao.service';

const coletaId = '12345678-1234-5678-9abc-123456789abc';
const rota = `/coletas/${coletaId}/distribuicao`;
const linkPrivado = `${rota}#privado%2Bteste`;
const baseApi = `/api/coletas/${coletaId}`;
const rotaConta = `/minhas-coletas/${coletaId}/administracao`;
const apiConta = `${baseApi}/administracao`;
const prazoSalvo = '2030-12-31T18:00:00-03:00';
const semCorpo = { status: 204, statusText: 'No Content' };

function emPreparacao(...emails: string[]): Distribuicao {
  return {
    situacao: 'EM_PREPARACAO',
    destinatarios: emails.map((email) => ({ email, situacaoEnvio: 'PENDENTE' })),
  };
}

describe('Distribuição da Coleta', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let pagina: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  function requisicao(method: string, operacao: string, credencial = 'privado+teste'): TestRequest {
    const chamada = http.expectOne({ method, url: `${baseApi}/${operacao}` });
    expect(chamada.request.headers.get('Authorization')).toBe(`Bearer ${credencial}`);
    expect(chamada.request.cache).toBe('no-store');
    return chamada;
  }

  function conta(method: string, operacao: string): TestRequest {
    const chamada = http.expectOne({ method, url: `${apiConta}/${operacao}` });
    expect(chamada.request.headers.has('Authorization')).toBe(false);
    expect(chamada.request.cache).toBe('no-store');
    return chamada;
  }

  function preencher(campo: HTMLInputElement, valor: string): void {
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function campo(id: string): HTMLInputElement {
    const input = pagina.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) throw new Error(`Campo não encontrado: ${id}`);
    return input;
  }

  async function abrir(link = linkPrivado): Promise<void> {
    await harness.navigateByUrl(link);
    if (!harness.routeNativeElement) throw new Error('Rota não renderizada');
    pagina = harness.routeNativeElement;
  }

  async function estabilizar(): Promise<void> {
    await harness.fixture.whenStable();
  }

  function campos(): HTMLInputElement[] {
    return Array.from(pagina.querySelectorAll('input[inputmode="email"]'));
  }

  function buscarBotao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(pagina.querySelectorAll('button')).find(
      (elemento) => elemento.textContent?.trim() === rotulo,
    );
  }

  function botao(rotulo: string): HTMLButtonElement {
    const encontrado = buscarBotao(rotulo);
    if (!encontrado) throw new Error(`Botão não encontrado: ${rotulo}`);
    return encontrado;
  }

  function editar(indice: number, email: string): void {
    const campo = campos()[indice];
    campo.value = email;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('salva configuração por sessão, preserva o deslocamento, remove o prazo com null e não envia', async () => {
    const inicial = {
      ...emPreparacao('inicial@example.test'),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    };
    await abrir(`${rotaConta}#ignorado`);
    conta('GET', 'distribuicao').flush(inicial);
    await estabilizar();
    expect(buscarBotao('Conceder acesso')).toBeUndefined();
    editar(0, 'corrigido@example.test');
    await estabilizar();
    botao('Salvar lista').click();
    const destinatarios = conta('PUT', 'destinatarios');
    expect(destinatarios.request.body).toEqual({ destinatarios: ['corrigido@example.test'] });
    destinatarios.flush(null, semCorpo);
    const comDestinatarios = { ...inicial, ...emPreparacao('corrigido@example.test') };
    conta('GET', 'distribuicao').flush(comDestinatarios);
    await estabilizar();
    preencher(campo('prazo-participacao'), prazoSalvo);
    await estabilizar();
    botao('Salvar prazo').click();
    const prazo = conta('PUT', 'prazo-participacao');
    expect(prazo.request.body).toEqual({ prazoParticipacao: prazoSalvo });
    prazo.flush(null, semCorpo);
    conta('GET', 'distribuicao').flush({ ...comDestinatarios, prazoParticipacao: prazoSalvo });
    await estabilizar();
    expect(campo('prazo-participacao').value).toBe(prazoSalvo);
    preencher(campo('prazo-participacao'), '');
    await estabilizar();
    botao('Salvar prazo').click();
    const remover = conta('PUT', 'prazo-participacao');
    expect(remover.request.body).toEqual({ prazoParticipacao: null });
    remover.flush(null, semCorpo);
    conta('GET', 'distribuicao').flush(comDestinatarios);
    await estabilizar();
    const modalidade = pagina.querySelector('select');
    if (!modalidade) throw new Error('Modalidade não encontrada');
    modalidade.value = 'IDENTIFICADA';
    modalidade.dispatchEvent(new Event('change', { bubbles: true }));
    await estabilizar();
    botao('Salvar modalidade').click();
    const salvar = conta('PUT', 'modalidade');
    expect(salvar.request.body).toEqual({ modalidade: 'IDENTIFICADA' });
    salvar.flush(null, semCorpo);
    conta('GET', 'distribuicao').flush({ ...comDestinatarios, modalidade: 'IDENTIFICADA' });
    await estabilizar();
    expect(pagina.querySelector('select')?.value).toBe('IDENTIFICADA');
    http.expectNone((req) => req.method === 'POST');
  });

  it('preserva os campos ainda não salvos ao confirmar outro e só libera envio após salvar todos', async () => {
    const inicial = {
      ...emPreparacao('inicial@example.test'),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    };
    await abrir(rotaConta);
    conta('GET', 'distribuicao').flush(inicial);
    await estabilizar();
    editar(0, 'corrigido@example.test');
    const prazoDigitado = '2030-12-31T18:00-03:00';
    preencher(campo('prazo-participacao'), prazoDigitado);
    const modalidade = pagina.querySelector('select');
    if (!modalidade) throw new Error('Modalidade não encontrada');
    modalidade.value = 'IDENTIFICADA';
    modalidade.dispatchEvent(new Event('change', { bubbles: true }));
    await estabilizar();
    botao('Salvar lista').click();
    conta('PUT', 'destinatarios').flush(null, semCorpo);
    const comDestinatarios = { ...inicial, ...emPreparacao('corrigido@example.test') };
    conta('GET', 'distribuicao').flush(comDestinatarios);
    await estabilizar();
    expect(campos()[0].value).toBe('corrigido@example.test');
    expect(botao('Salvar lista').disabled).toBe(true);
    expect(campo('prazo-participacao').value).toBe(prazoDigitado);
    expect(pagina.querySelector('select')?.value).toBe('IDENTIFICADA');
    expect(botao('Enviar convites').disabled).toBe(true);
    botao('Enviar convites').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    http.expectNone({ method: 'POST', url: `${apiConta}/envio` });

    botao('Salvar prazo').click();
    const prazo = conta('PUT', 'prazo-participacao');
    expect(prazo.request.body).toEqual({ prazoParticipacao: prazoDigitado });
    prazo.flush(null, semCorpo);
    conta('GET', 'distribuicao').flush({}, { status: 503, statusText: 'Unavailable' });
    await estabilizar();
    botao('Consultar novamente').click();
    const comPrazo = { ...comDestinatarios, prazoParticipacao: prazoSalvo };
    conta('GET', 'distribuicao').flush(comPrazo);
    await estabilizar();
    expect(campo('prazo-participacao').value).toBe(prazoSalvo);
    expect(pagina.querySelector('select')?.value).toBe('IDENTIFICADA');
    expect(botao('Salvar prazo').disabled).toBe(true);
    expect(botao('Enviar convites').disabled).toBe(true);
    expect(pagina.querySelector('#estado-lista')?.textContent).toContain('prazo ou modalidade');
    botao('Enviar convites').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    http.expectNone({ method: 'POST', url: `${apiConta}/envio` });

    botao('Salvar modalidade').click();
    const salvar = conta('PUT', 'modalidade');
    expect(salvar.request.body).toEqual({ modalidade: 'IDENTIFICADA' });
    salvar.flush(null, semCorpo);
    conta('GET', 'distribuicao').flush({ ...comPrazo, modalidade: 'IDENTIFICADA' });
    await estabilizar();
    expect(campo('prazo-participacao').value).toBe(prazoSalvo);
    expect(botao('Salvar modalidade').disabled).toBe(true);
    expect(botao('Enviar convites').disabled).toBe(false);
    http.expectNone({ method: 'POST', url: `${apiConta}/envio` });
    botao('Enviar convites').click();
    conta('POST', 'envio').flush({
      ...encerrada(['corrigido@example.test', 'ACEITO_SMTP']),
      prazoParticipacao: prazoSalvo,
      estadoParticipacao: 'ABERTA',
      modalidade: 'IDENTIFICADA',
    });
    conta('GET', 'acessos-consulta').flush({ acessos: [] });
    await estabilizar();
    expect(pagina.textContent).toContain('Aceito pelo servidor de e-mail');
  });

  it('reconcilia envio incerto e encerra a participação mesmo durante o envio', async () => {
    await abrir(rotaConta);
    conta('GET', 'distribuicao').flush({
      ...emPreparacao('ana@example.test'),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    });
    await estabilizar();
    botao('Enviar convites').click();
    conta('POST', 'envio').flush({}, { status: 503, statusText: 'Unavailable' });
    const leitura = conta('GET', 'distribuicao');
    await estabilizar();
    expect(buscarBotao('Enviar convites')).toBeUndefined();
    const emEnvio = {
      ...encerrada(['ana@example.test', 'ACEITO_SMTP']),
      situacao: 'EM_ENVIO',
      estadoParticipacao: 'ABERTA',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    };
    leitura.flush(emEnvio);
    conta('GET', 'acessos-consulta').flush({ acessos: [] });
    await estabilizar();
    expect(pagina.textContent).toContain('Aceito pelo servidor de e-mail');
    expect(pagina.textContent).toContain('não garante a chegada');
    expect(buscarBotao('Enviar convites')).toBeUndefined();
    botao('Encerrar Coleta').click();
    await estabilizar();
    http.expectNone({ method: 'PUT', url: `${apiConta}/encerramento` });
    const confirmar = botao('Confirmar encerramento');
    expect(document.activeElement).toBe(confirmar);
    confirmar.click();
    conta('PUT', 'encerramento').flush(null, semCorpo);
    conta('GET', 'distribuicao').flush({ ...emEnvio, estadoParticipacao: 'ENCERRADA' });
    conta('GET', 'acessos-consulta').flush({ acessos: [] });
    await estabilizar();
    expect(pagina.textContent).toContain('Estado da participação: Encerrada');
    expect(document.activeElement?.textContent).toContain('Estado da participação: Encerrada');
    expect(buscarBotao('Encerrar Coleta')).toBeUndefined();
    expect(buscarBotao('Atualizar situação')).toBeDefined();
    http.expectNone({ method: 'POST', url: `${apiConta}/envio` });
  });

  it('concede e revoga acesso de consulta pela conta sem exibir links', async () => {
    await abrir(rotaConta);
    conta('GET', 'distribuicao').flush({
      ...encerrada(),
      estadoParticipacao: 'ENCERRADA',
      prazoParticipacao: prazoSalvo,
      modalidade: 'ANONIMA',
    });
    conta('GET', 'acessos-consulta').flush({ acessos: [] });
    await estabilizar();
    preencher(campo('email-consulta'), 'consulta@example.test');
    await estabilizar();
    botao('Conceder acesso').click();
    const conceder = conta('POST', 'acessos-consulta');
    expect(conceder.request.body).toEqual({ email: 'consulta@example.test' });
    conceder.flush({ acessoId: 'id-acesso', situacaoEnvio: 'ACEITO_SMTP', link: 'segredo' });
    conta('GET', 'acessos-consulta').flush({
      acessos: [
        {
          acessoId: 'id-acesso',
          situacaoEnvio: 'ACEITO_SMTP',
          email: 'consulta@example.test',
          link: 'segredo',
        },
      ],
    });
    await estabilizar();
    expect(pagina.textContent).toContain('Envio do acesso: Aceito pelo servidor de e-mail');
    expect(pagina.textContent).toContain('consulta@example.test');
    expect(pagina.textContent).not.toContain('segredo');
    expect(pagina.querySelector('a')).toBeNull();
    botao('Revogar acesso').click();
    conta('DELETE', 'acessos-consulta/id-acesso').flush(null, semCorpo);
    conta('GET', 'acessos-consulta').flush({ acessos: [] });
    await estabilizar();
    expect(pagina.textContent).toContain('Acesso revogado');
    expect(pagina.textContent).not.toContain('consulta@example.test');
  });

  it('associa a rejeição do prazo ao campo sem descartar o valor digitado', async () => {
    await abrir(rotaConta);
    conta('GET', 'distribuicao').flush({
      ...emPreparacao(),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    });
    await estabilizar();
    const prazo = campo('prazo-participacao');
    preencher(prazo, 'data sem deslocamento');
    await estabilizar();
    botao('Salvar prazo').click();
    conta('PUT', 'prazo-participacao').flush(
      { pendencias: ['prazoParticipacao'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await estabilizar();
    expect(prazo.value).toBe('data sem deslocamento');
    expect(prazo.getAttribute('aria-invalid')).toBe('true');
    expect(pagina.querySelector('#erro-admin')?.textContent).toContain('alteração não foi aceita');
    expect(pagina.textContent).not.toContain('Prazo salvo');
  });

  it('descarta a leitura da Coleta anterior ao trocar o alvo e trata 404 sem expor detalhes', async () => {
    await abrir(rotaConta);
    const anterior = conta('GET', 'distribuicao');
    const outroId = '87654321-4321-8765-9abc-123456789abc';
    await abrir(`/minhas-coletas/${outroId}/administracao`);
    expect(anterior.cancelled).toBe(true);
    http
      .expectOne({ method: 'GET', url: `/api/coletas/${outroId}/administracao/distribuicao` })
      .flush(
        { mensagem: 'Dados privados', destinatarios: [{ email: 'oculto@example.test' }] },
        { status: 404, statusText: 'Not Found' },
      );
    await estabilizar();
    expect(pagina.textContent).toContain('Esta administração não está disponível');
    expect(pagina.textContent).not.toMatch(/Dados privados|oculto@example.test/);
    expect(pagina.querySelector('button, input')).toBeNull();
  });

  it('oculta conteúdo protegido após 401, mantém a entrada da conta e não recorre ao link', async () => {
    await abrir(`${rotaConta}#ignorado`);
    conta('GET', 'distribuicao').flush({
      ...emPreparacao('ana@example.test'),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: prazoSalvo,
      modalidade: 'ANONIMA',
    });
    await estabilizar();
    botao('Enviar convites').click();
    conta('POST', 'envio').flush({}, { status: 401, statusText: 'Unauthorized' });
    await estabilizar();
    const entrada = pagina.querySelector('a');
    expect(entrada?.getAttribute('href')).toBe('/api/sessao/entrar?destino=minhas-coletas');
    expect(document.activeElement).toBe(entrada);
    expect(pagina.querySelector('button, input')).toBeNull();
    expect(pagina.textContent).not.toMatch(/ana@example.test|2030-12-31/);
    http.expectNone({ url: `${baseApi}/distribuicao` });
  });

  it('informa a recusa da mutação por origem sem confirmar nem repetir a operação', async () => {
    await abrir(rotaConta);
    conta('GET', 'distribuicao').flush({
      ...emPreparacao('ana@example.test'),
      estadoParticipacao: 'EM_PREPARACAO',
      prazoParticipacao: null,
      modalidade: 'ANONIMA',
    });
    await estabilizar();
    botao('Enviar convites').click();
    conta('POST', 'envio').flush({}, { status: 403, statusText: 'Forbidden' });
    await estabilizar();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
      'A operação foi recusada',
    );
    expect(pagina.textContent).not.toContain('Tentativa de envio encerrada');
    http.expectNone({ method: 'POST', url: `${apiConta}/envio` });
  });

  it('edita os destinatários, salva sem enviar e reabre com a lista retornada pela API', async () => {
    await abrir();
    expect(pagina.textContent).toContain('Carregando a distribuição');
    requisicao('GET', 'distribuicao').flush(
      emPreparacao('inicial@example.test', 'remover@example.test'),
    );
    await estabilizar();
    expect(campos()[0].labels?.[0]?.textContent).toBe('E-mail 1');

    editar(0, 'corrigido@example.test');
    pagina.querySelector<HTMLButtonElement>('[aria-label="Remover e-mail 2"]')?.click();
    botao('Adicionar e-mail').click();
    await estabilizar();
    expect(document.activeElement).toBe(campos()[1]);
    editar(1, 'adicionado@example.test');
    await estabilizar();

    botao('Salvar lista').click();
    const salvar = requisicao('PUT', 'destinatarios');
    expect(salvar.request.body).toEqual({
      destinatarios: ['corrigido@example.test', 'adicionado@example.test'],
    });
    await estabilizar();
    expect(campos()[0].matches(':disabled')).toBe(true);
    salvar.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar();
    expect(pagina.textContent).toContain('Lista salva. Nenhum convite foi enviado.');
    expect(botao('Salvar lista').disabled).toBe(true);
    http.expectNone((chamada) => chamada.method === 'POST');

    await harness.navigateByUrl('/coletas/nova');
    http.expectOne({ method: 'GET', url: '/api/sessao' }).flush({ autenticada: false });
    await estabilizar();
    await abrir();
    requisicao('GET', 'distribuicao').flush(
      emPreparacao('corrigido@example.test', 'adicionado@example.test'),
    );
    await estabilizar();
    expect(campos().map(({ value }) => value)).toEqual([
      'corrigido@example.test',
      'adicionado@example.test',
    ]);
    expect(pagina.textContent).toContain('Em preparação');
    expect(pagina.textContent).not.toContain('privado+teste');
    http.expectNone((chamada) => chamada.url.startsWith('/api/sessao'));
  });

  it.each([rota, `${rota}?credencial=privado`, '/coletas/id-invalido/distribuicao#privado'])(
    'não consulta nem mostra ações sem link privado válido (%s)',
    async (link) => {
      await abrir(link);
      expect(pagina.textContent).toContain('Esta distribuição não está disponível');
      expect(campos()).toHaveLength(0);
      expect(pagina.querySelector('button')).toBeNull();
    },
  );

  it.each([
    [400, 'Bad Request', 'privado+teste'],
    [404, 'Not Found', 'convite-teste'],
  ])(
    'trata %i na abertura como indisponibilidade genérica',
    async (status, statusText, credencial) => {
      await abrir(`${rota}#${encodeURIComponent(credencial)}`);
      requisicao('GET', 'distribuicao', credencial).flush(
        { mensagem: 'Detalhe privado', destinatarios: [{ email: 'oculto@example.test' }] },
        { status, statusText },
      );
      await estabilizar();
      expect(pagina.textContent).toContain('Esta distribuição não está disponível');
      expect(pagina.textContent).not.toMatch(/Detalhe privado|oculto@example.test/);
      expect(campos()).toHaveLength(0);
      expect(pagina.querySelector('button')).toBeNull();
    },
  );

  it('distingue falha temporária de preparação vazia e só oferece repetir a consulta', async () => {
    await abrir();
    requisicao('GET', 'distribuicao').flush({}, { status: 503, statusText: 'Service Unavailable' });
    await estabilizar();
    expect(pagina.textContent).toContain('Não foi possível consultar');
    expect(pagina.textContent).not.toContain('Nenhum destinatário');
    expect(pagina.querySelectorAll('button')).toHaveLength(1);
    botao('Consultar novamente').click();
    requisicao('GET', 'distribuicao').flush(emPreparacao());
    await estabilizar();
    expect(pagina.textContent).toContain('Nenhum destinatário');
    expect(botao('Adicionar e-mail').disabled).toBe(false);
  });

  it('não mantém dados autorizados quando a credencial muda na mesma rota', async () => {
    await abrir();
    requisicao('GET', 'distribuicao').flush(emPreparacao('anterior@example.test'));
    await estabilizar();
    expect(campos()[0].value).toBe('anterior@example.test');

    await abrir(`${rota}#convite-teste`);
    expect(campos()).toHaveLength(0);
    const chamada = requisicao('GET', 'distribuicao', 'convite-teste');
    await abrir(rota);
    expect(chamada.cancelled).toBe(true);
    expect(campos()).toHaveLength(0);
    expect(pagina.querySelector('button')).toBeNull();
  });

  async function abrirEmPreparacao(...emails: string[]): Promise<void> {
    await abrir();
    requisicao('GET', 'distribuicao').flush(emPreparacao(...emails));
    await estabilizar();
  }

  function semEdicaoNemEnvio(): void {
    expect(campos()).toHaveLength(0);
    expect(buscarBotao('Salvar lista')).toBeUndefined();
    expect(buscarBotao('Adicionar e-mail')).toBeUndefined();
    expect(buscarBotao('Enviar convites')).toBeUndefined();
  }

  it('preserva a edição rejeitada no salvamento e associa a pendência ao campo', async () => {
    await abrir();
    requisicao('GET', 'distribuicao').flush(
      emPreparacao('primeiro@example.test', 'segundo@example.test'),
    );
    await estabilizar();
    editar(1, 'em-correcao');
    await estabilizar();
    botao('Salvar lista').click();
    requisicao('PUT', 'destinatarios').flush(
      { pendencias: ['destinatarios[1]'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await estabilizar();
    const [primeiro, segundo] = campos();
    expect(primeiro.getAttribute('aria-invalid')).toBeNull();
    expect(segundo.value).toBe('em-correcao');
    expect(segundo.getAttribute('aria-invalid')).toBe('true');
    expect(
      pagina.querySelector(`[id="${segundo.getAttribute('aria-describedby')}"]`)?.textContent,
    ).toContain('Revise este endereço');
    expect(pagina.textContent).not.toContain('Lista salva');
  });

  it('indica lista vazia, lista inválida e edições não salvas sem iniciar a tentativa', async () => {
    await abrirEmPreparacao();
    botao('Enviar convites').click();
    await estabilizar();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
      'pelo menos um destinatário',
    );

    botao('Adicionar e-mail').click();
    await estabilizar();
    editar(0, 'ana@dominio');
    await estabilizar();
    expect(pagina.textContent).toContain('Salve as alterações da lista antes de enviar');
    const enviar = botao('Enviar convites');
    expect(enviar.disabled).toBe(true);
    enviar.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });

    botao('Salvar lista').click();
    requisicao('PUT', 'destinatarios').flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar();
    botao('Enviar convites').click();
    await estabilizar();
    expect(campos()[0].getAttribute('aria-invalid')).toBe('true');
    expect(pagina.textContent).toContain('Informe um endereço de e-mail válido');
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });

    editar(0, 'ana@example.test');
    await estabilizar();
    botao('Salvar lista').click();
    requisicao('PUT', 'destinatarios').flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar();
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });
    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(encerrada(['ana@example.test', 'ACEITO_SMTP']));
    await estabilizar();
    semEdicaoNemEnvio();
  });

  it('associa 400 do envio ao índice da lista salva e mantém os valores para correção', async () => {
    await abrirEmPreparacao('ana@example.test', 'bruno@example.test');
    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(
      { pendencias: ['destinatarios[1]'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await estabilizar();
    const [primeiro, segundo] = campos();
    expect(primeiro.getAttribute('aria-invalid')).toBeNull();
    expect(segundo.value).toBe('bruno@example.test');
    expect(segundo.getAttribute('aria-invalid')).toBe('true');
    expect(
      pagina.querySelector(`[id="${segundo.getAttribute('aria-describedby')}"]`)?.textContent,
    ).toContain('Revise este endereço');
    editar(1, 'novo@example.test');
    await estabilizar();
    expect(botao('Salvar lista').disabled).toBe(false);
    expect(botao('Enviar convites').disabled).toBe(true);
  });

  it('indica prazo vencido na distribuição sem expor a mensagem bruta da API', async () => {
    await abrirEmPreparacao('ana@example.test');
    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(
      { mensagem: 'Detalhe interno', pendencias: ['prazoParticipacao'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await estabilizar();
    expect(pagina.querySelector('[role="alert"]')?.textContent).toContain(
      'prazo de participação venceu',
    );
    expect(pagina.textContent).not.toContain('Detalhe interno');
    expect(campos()[0].value).toBe('ana@example.test');
    expect(campos()[0].getAttribute('aria-invalid')).toBeNull();
  });

  it('avisa sobre a tentativa única, bloqueia ações no POST e distingue os desfechos, inclusive ao reabrir', async () => {
    const resultado = encerrada(
      ['ana@example.test', 'ACEITO_SMTP'],
      ['bruno@example.test', 'FALHA_DEFINITIVA'],
      ['lia@example.test', 'NAO_CONFIRMADO'],
      ['eva@example.test', 'NAO_DESPACHADO'],
    );
    await abrirEmPreparacao(...resultado.destinatarios.map(({ email }) => email));
    const enviar = botao('Enviar convites');
    expect(enviar.getAttribute('aria-describedby')).toContain('aviso-tentativa');
    expect(pagina.querySelector('#aviso-tentativa')?.textContent).toMatch(
      /única tentativa[\s\S]*nem\s+reenviar/,
    );
    enviar.click();
    const envio = requisicao('POST', 'envio');
    expect(envio.request.body).toBeNull();
    await estabilizar();
    expect(enviar.matches(':disabled')).toBe(true);
    expect(campos()[0].matches(':disabled')).toBe(true);
    expect(pagina.textContent).toContain('Enviando convites');
    enviar.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });

    function verificarDesfechos(): void {
      semEdicaoNemEnvio();
      expect(pagina.textContent).toContain('Tentativa de envio encerrada');
      const itens = Array.from(pagina.querySelectorAll('ul li'), ({ children }) =>
        Array.from(children, ({ textContent }) => textContent?.trim()),
      );
      expect(itens).toEqual([
        ['ana@example.test', 'Aceito pelo servidor de e-mail'],
        ['bruno@example.test', 'Falha definitiva no envio'],
        ['lia@example.test', 'Envio não confirmado'],
        ['eva@example.test', 'Despacho não iniciado'],
      ]);
      expect(pagina.textContent).toContain('não garante a chegada à caixa de entrada');
      expect(pagina.textContent).not.toMatch(/convite-secreto|participação encerrada|respondeu/i);
      expect(pagina.querySelector('a')).toBeNull();
    }

    envio.flush({
      ...resultado,
      estadoParticipacao: 'ABERTA',
      destinatarios: resultado.destinatarios.map((destinatario) => ({
        ...destinatario,
        linkConvite: 'convite-secreto',
        respondeu: true,
      })),
    });
    await estabilizar();
    verificarDesfechos();

    await harness.navigateByUrl('/');
    await abrir();
    requisicao('GET', 'distribuicao').flush(resultado);
    await estabilizar();
    verificarDesfechos();
  });

  it('mantém somente consulta quando todos os envios falham com resposta 200', async () => {
    await abrirEmPreparacao('ana@example.test', 'bruno@example.test');
    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(
      encerrada(
        ['ana@example.test', 'FALHA_DEFINITIVA'],
        ['bruno@example.test', 'FALHA_DEFINITIVA'],
      ),
    );
    await estabilizar();
    expect(pagina.textContent?.match(/Falha definitiva no envio/g)).toHaveLength(2);
    semEdicaoNemEnvio();
  });

  it.each(['PUT', 'POST'])('reconsulta a distribuição após conflito no %s', async (metodo) => {
    await abrirEmPreparacao('ana@example.test');
    if (metodo === 'PUT') {
      editar(0, 'marina@example.test');
      await estabilizar();
      botao('Salvar lista').click();
    } else {
      botao('Enviar convites').click();
    }
    requisicao(metodo, metodo === 'PUT' ? 'destinatarios' : 'envio').flush(
      {},
      { status: 409, statusText: 'Conflict' },
    );
    const consulta = requisicao('GET', 'distribuicao');
    await estabilizar();
    semEdicaoNemEnvio();
    consulta.flush(encerrada(['ana@example.test', 'NAO_CONFIRMADO']));
    await estabilizar();
    expect(pagina.textContent).toContain('Envio não confirmado');
    expect(pagina.textContent).not.toContain('marina@example.test');
    semEdicaoNemEnvio();
  });

  it('consulta após perder a conexão no POST e permite atualizar os desfechos sem reenviar', async () => {
    await abrirEmPreparacao('ana@example.test', 'bruno@example.test');
    botao('Enviar convites').click();
    requisicao('POST', 'envio').error(new ProgressEvent('error'));
    requisicao('GET', 'distribuicao').flush({
      situacao: 'EM_ENVIO',
      destinatarios: [
        { email: 'ana@example.test', situacaoEnvio: 'EM_DESPACHO' },
        { email: 'bruno@example.test', situacaoEnvio: 'PENDENTE' },
      ],
    } satisfies Distribuicao);
    await estabilizar();
    expect(pagina.textContent).toContain('Tentativa de envio em andamento');
    expect(pagina.textContent).toContain('Despacho em processamento');
    expect(pagina.textContent).toContain('Aguardando despacho');
    semEdicaoNemEnvio();

    botao('Atualizar situação').click();
    requisicao('GET', 'distribuicao').flush(
      encerrada(['ana@example.test', 'NAO_CONFIRMADO'], ['bruno@example.test', 'NAO_DESPACHADO']),
    );
    await estabilizar();
    expect(pagina.textContent).toContain('Envio não confirmado');
    expect(pagina.textContent).toContain('Despacho não iniciado');
    semEdicaoNemEnvio();
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });
  });

  it('só volta a oferecer envio explícito após confirmar o preparo por GET', async () => {
    await abrirEmPreparacao('ana@example.test');
    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(emPreparacao('ana@example.test'));
    const estadoIncerto = requisicao('GET', 'distribuicao');
    await estabilizar();
    semEdicaoNemEnvio();
    estadoIncerto.flush({}, { status: 503, statusText: 'Service Unavailable' });
    await estabilizar();
    semEdicaoNemEnvio();
    expect(pagina.textContent).toContain('Não foi possível confirmar a situação da tentativa');
    botao('Consultar novamente').click();
    requisicao('GET', 'distribuicao').flush(emPreparacao('bruno@example.test'));
    await estabilizar();
    expect(campos()[0].value).toBe('bruno@example.test');
    http.expectNone({ method: 'POST', url: `${baseApi}/envio` });

    botao('Enviar convites').click();
    requisicao('POST', 'envio').flush(encerrada(['bruno@example.test', 'ACEITO_SMTP']));
    await estabilizar();
    semEdicaoNemEnvio();
  });
});

function encerrada(
  ...itens: [string, Distribuicao['destinatarios'][number]['situacaoEnvio']][]
): Distribuicao {
  return {
    situacao: 'ENVIO_ENCERRADO',
    destinatarios: itens.map(([email, situacaoEnvio]) => ({ email, situacaoEnvio })),
  };
}
