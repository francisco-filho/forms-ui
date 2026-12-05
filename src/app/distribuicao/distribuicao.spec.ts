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

  async function abrir(link = linkPrivado): Promise<void> {
    await harness.navigateByUrl(link);
    if (!harness.routeNativeElement) throw new Error('Rota não renderizada');
    pagina = harness.routeNativeElement;
  }

  async function estabilizar(): Promise<void> {
    await harness.fixture.whenStable();
  }

  function campos(): HTMLInputElement[] {
    return Array.from(pagina.querySelectorAll('input[type="email"]'));
  }

  function botao(rotulo: string): HTMLButtonElement {
    const encontrado = Array.from(pagina.querySelectorAll('button')).find(
      (elemento) => elemento.textContent?.trim() === rotulo,
    );
    if (!encontrado) throw new Error(`Botão não encontrado: ${rotulo}`);
    return encontrado;
  }

  function editar(indice: number, email: string): void {
    const campo = campos()[indice];
    campo.value = email;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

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
});
