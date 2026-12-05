import { BrowserPlatformLocation, PlatformLocation } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AppShell } from './app-shell';
import { routes } from './app.routes';
import { DefinicaoConvite } from './formulario.service';

const rotaNovaColeta = '/coletas/nova';
const finalidade = 'Entender as necessidades da equipe';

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

  it('opens the new collection page without sign-in and accepts a purpose through a labeled field', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
    const pagina: HTMLElement = fixture.nativeElement;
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
    expect(pagina.textContent).toContain('Este convite não está disponível');

    await router.navigateByUrl(rotaNovaColeta, { replaceUrl: true });
    await fixture.whenStable();
    expect(obterFinalidade(pagina).value).toBe('');
  });

  it('keeps the creation action disabled after typing and describes the prerequisite', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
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

  it('opens the invitation at its existing address with its credential and published question', async () => {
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
    await fixture.whenStable();

    expect(pagina.querySelector('h1')?.textContent).toBe('Conhecer a equipe');
    expect(pagina.querySelector('label')?.textContent).toContain('Como podemos melhorar?');
    expect(pagina.querySelector('input[type="text"]')).not.toBeNull();
    expect(window.location.hash).toBe('#convite%20teste');
  });

  it('does not offer an implicit submit or show a result when pressing Enter in the purpose field', async () => {
    const fixture = await abrirPagina(rotaNovaColeta);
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
