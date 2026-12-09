import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { TipoOpcoesDetalhe } from './tipos-opcoes.service';

const catalogo = '/tipos-de-opcoes';
const id = '10000000-0000-4000-8000-000000000001';
const rota = `${catalogo}/${id}`;
const novo = `${catalogo}/novo`;
const credencial = 'credencial-ficticia';
const link = `https://forms.example.test${rota}#${credencial}`;
const opcao = {
  id: '20000000-0000-4000-8000-000000000001',
  rotulo: 'Suporte',
  classificacao: 'COMUM',
} as const;
const tipo: TipoOpcoesDetalhe = {
  tipoOpcoesId: id,
  versaoId: 'versao-inicial',
  nome: 'Departamentos',
  disponibilizacao: 'SOB_DEMANDA',
  opcoes: [opcao],
};

describe('Catálogo e edição de Tipos de Opções', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  function tela(): HTMLElement {
    const pagina = harness.routeNativeElement;
    if (!pagina) throw new Error('Página não encontrada');
    return pagina;
  }

  function campo(seletor: string): HTMLInputElement | HTMLSelectElement {
    const controle = tela().querySelector(seletor);
    if (controle instanceof HTMLInputElement || controle instanceof HTMLSelectElement)
      return controle;
    throw new Error(`Campo não encontrado: ${seletor}`);
  }

  function preencher(seletor: string, valor: string): void {
    const controle = campo(seletor);
    controle.value = valor;
    controle.dispatchEvent(
      new Event(controle instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
  }

  function clicar(texto: string): void {
    const botao = [...tela().querySelectorAll('button')].find(
      (botao) => botao.textContent.trim() === texto,
    );
    if (!botao) throw new Error(`Botão não encontrado: ${texto}`);
    botao.click();
  }

  const atualizar = () => harness.fixture.whenStable();

  function esperarHttp(method: string, rotaWeb: string) {
    return http.expectOne({ method, url: `/api${rotaWeb}` });
  }

  async function abrirDetalhe(fragmento = ''): Promise<void> {
    await harness.navigateByUrl(`${rota}${fragmento}`);
    const consulta = esperarHttp('GET', rota);
    expect(consulta.request.headers.has('Authorization')).toBe(false);
    consulta.flush(tipo);
    await atualizar();
  }

  it('cadastra sem login com opções ordenadas e classificadas e mostra o link somente após o 201', async () => {
    await harness.navigateByUrl(novo);
    preencher('#nome-tipo', tipo.nome);
    preencher('#modo-tipo', 'SOB_DEMANDA');
    preencher('#rotulo-tipo-0', 'Suporte');
    clicar('Adicionar opção');
    await atualizar();
    preencher('#rotulo-tipo-1', 'Não sei');
    preencher('#classificacao-tipo-1', 'NAO_SEI');
    clicar('Subir opção 2');
    await atualizar();
    clicar('Cadastrar Tipo de Opções');
    const cadastro = esperarHttp('POST', catalogo);
    expect(cadastro.request.headers.has('Authorization')).toBe(false);
    expect(cadastro.request.body).toEqual({
      nome: tipo.nome,
      disponibilizacao: 'SOB_DEMANDA',
      opcoes: [
        { rotulo: 'Não sei', classificacao: 'NAO_SEI' },
        { rotulo: 'Suporte', classificacao: 'COMUM' },
      ],
    });
    await atualizar();
    expect(tela().querySelector('#link-privado-tipo')).toBeNull();
    const router = TestBed.inject(Router);
    expect(await router.navigateByUrl(catalogo)).toBe(false);
    expect(router.url).toBe(novo);
    expect(tela().querySelector(`a[href="${catalogo}"]`)).toBeNull();
    expect(tela().querySelector('[role="status"]')?.textContent).toContain('Aguarde');
    expect(cadastro.cancelled).toBe(false);
    cadastro.flush(
      { tipoOpcoesId: id, versaoId: tipo.versaoId, linkPrivado: link },
      { status: 201, statusText: 'Created' },
    );
    await atualizar();
    expect(tela().textContent).toContain('Tipo de Opções cadastrado');
    expect(campo('#link-privado-tipo').value).toBe(link);
    expect(tela().querySelector('form')).toBeNull();
    expect(tela().querySelector(`a[href="${catalogo}"]`)?.textContent).toBe('Voltar ao catálogo');

    await harness.navigateByUrl(catalogo);
    const lista = esperarHttp('GET', catalogo);
    expect(lista.request.headers.has('Authorization')).toBe(false);
    lista.flush([{ ...tipo, linkPrivado: link }]);
    await atualizar();
    expect(tela().querySelector(`a[href="${rota}"]`)?.textContent.trim()).toBe(tipo.nome);
    expect(tela().querySelector('a[href*="#"], #link-privado-tipo')).toBeNull();

    await harness.navigateByUrl(rota);
    esperarHttp('GET', rota).flush({ ...tipo, linkPrivado: link });
    await atualizar();
    expect(tela().querySelector('ol')?.textContent).toContain(opcao.rotulo);
    expect(tela().querySelector('form, a[href*="#"], #link-privado-tipo')).toBeNull();
    expect(tela().textContent).not.toContain(credencial);
  });

  it('libera a navegação após falha no cadastro sem apagar o rascunho ou confirmar o link', async () => {
    await harness.navigateByUrl(novo);
    preencher('#nome-tipo', tipo.nome);
    preencher('#rotulo-tipo-0', opcao.rotulo);
    clicar('Cadastrar Tipo de Opções');
    esperarHttp('POST', catalogo).flush(null, { status: 503, statusText: 'Unavailable' });
    await atualizar();

    expect(tela().querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível confirmar',
    );
    expect(campo('#nome-tipo').value).toBe(tipo.nome);
    expect(tela().querySelector('#link-privado-tipo')).toBeNull();
    expect(tela().querySelector(`a[href="${catalogo}"]`)).not.toBeNull();
    expect(await TestBed.inject(Router).navigateByUrl(catalogo)).toBe(true);
    await atualizar();
    esperarHttp('GET', catalogo).flush([]);
  });

  it('preserva o ID da opção mantida, omite o ID da nova e mostra a versão confirmada', async () => {
    await abrirDetalhe(`#${credencial}`);
    preencher('#rotulo-tipo-0', 'Atendimento');
    clicar('Adicionar opção');
    await atualizar();
    preencher('#rotulo-tipo-1', 'Sem área');
    preencher('#classificacao-tipo-1', 'NAO_SE_APLICA');
    clicar('Salvar nova versão');
    const gravacao = esperarHttp('PUT', rota);
    expect(gravacao.request.headers.get('Authorization')).toBe(`Bearer ${credencial}`);
    expect(gravacao.request.body).toEqual({
      nome: tipo.nome,
      disponibilizacao: 'SOB_DEMANDA',
      opcoes: [
        { ...opcao, rotulo: 'Atendimento' },
        { rotulo: 'Sem área', classificacao: 'NAO_SE_APLICA' },
      ],
    });
    gravacao.flush({
      ...tipo,
      versaoId: 'versao-confirmada',
      opcoes: [
        { ...opcao, rotulo: 'Atendimento confirmado' },
        { id: 'opcao-confirmada', rotulo: 'Sem área', classificacao: 'NAO_SE_APLICA' },
      ],
    });
    await atualizar();
    expect(tela().textContent).toContain('versao-confirmada');
    expect(tela().textContent).toContain(
      'Nova versão salva. Vinculações existentes não foram alteradas.',
    );
    expect(campo('#rotulo-tipo-0').value).toBe('Atendimento confirmado');
    expect(tela().querySelector('a[href*="#"], #link-privado-tipo')).toBeNull();

    await abrirDetalhe();
    expect(tela().querySelector('form')).toBeNull();
  });

  it('associa as pendências de 400 aos controles sem descartar nome nem opções', async () => {
    await abrirDetalhe(`#${credencial}`);
    preencher('#nome-tipo', 'Nome em edição');
    preencher('#rotulo-tipo-0', 'Rótulo em edição');
    preencher('#classificacao-tipo-0', 'NAO_SEI');
    clicar('Salvar nova versão');
    esperarHttp('PUT', rota).flush(
      { pendencias: ['nome', 'opcoes[0].rotulo', 'opcoes[0].classificacao', 'opcoes[99].rotulo'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await atualizar();
    expect(tela().querySelector('[role="alert"]')?.textContent).toContain('A API rejeitou');
    for (const [seletor, valor, mensagem] of [
      ['#nome-tipo', 'Nome em edição', 'Revise o nome'],
      ['#rotulo-tipo-0', 'Rótulo em edição', 'Revise o rótulo'],
      ['#classificacao-tipo-0', 'NAO_SEI', 'Revise a classificação'],
    ]) {
      const controle = campo(seletor);
      expect(controle.value).toBe(valor);
      expect(controle.getAttribute('aria-invalid')).toBe('true');
      expect(
        tela().querySelector(`#${controle.getAttribute('aria-describedby')}`)?.textContent,
      ).toContain(mensagem);
    }
    expect(tela().textContent).not.toContain('Nova versão salva');
  });

  it('não confirma a gravação de um link incorreto nem revela a causa do 404', async () => {
    await abrirDetalhe('#credencial-de-outro-tipo');
    preencher('#rotulo-tipo-0', 'Rascunho mantido');
    clicar('Salvar nova versão');
    const gravacao = esperarHttp('PUT', rota);
    expect(gravacao.request.headers.get('Authorization')).toBe('Bearer credencial-de-outro-tipo');
    gravacao.flush(
      { mensagem: 'Credencial de outro Tipo' },
      { status: 404, statusText: 'Not Found' },
    );
    await atualizar();
    expect(tela().querySelector('[role="alert"]')?.textContent).toContain(
      'não está disponível para edição',
    );
    expect(tela().textContent).not.toMatch(/Nova versão salva|Credencial de outro Tipo/);
    expect(campo('#rotulo-tipo-0').value).toBe('Rascunho mantido');
  });

  it('diferencia carregamento, falha e lista pública vazia', async () => {
    await harness.navigateByUrl(catalogo);
    expect(tela().textContent).toContain('Carregando Tipos de Opções');
    esperarHttp('GET', catalogo).flush(null, { status: 503, statusText: 'Unavailable' });
    await atualizar();
    expect(tela().querySelector('[role="alert"]')?.textContent).toContain(
      'Não foi possível consultar',
    );
    expect(tela().textContent).not.toContain('Não há Tipos');
    clicar('Tentar novamente');
    esperarHttp('GET', catalogo).flush([]);
    await atualizar();
    expect(tela().querySelector('[role="status"]')?.textContent).toContain('Não há Tipos');
  });
});
