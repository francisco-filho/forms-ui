import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { DefinicaoConvite, FormularioService, RespostaDefinitiva } from './formulario.service';

const fixtureDefinition: DefinicaoConvite = {
  coletaId: 'coleta-1',
  finalidade: 'Conhecer a equipe',
  participacaoCompleta: false,
  estadoParticipacao: 'ABERTA' as const,
  prazoParticipacao: null,
  modalidade: 'IDENTIFICADA' as const,
  formularios: [
    {
      formularioId: 'form-1',
      versaoId: 'versao-1',
      titulo: 'Sobre você',
      formularioConcluido: false,
      campos: [
        {
          id: 'texto-1',
          rotulo: 'Seu nome',
          tipo: 'TEXTO_CURTO' as const,
          obrigatorio: true,
          ordem: 1,
        },
        {
          id: 'opcoes-1',
          rotulo: 'Departamento',
          tipo: 'SELECAO_UNICA' as const,
          obrigatorio: true,
          ordem: 2,
          apresentacao: 'COMBOBOX' as const,
          disponibilizacao: 'SOB_DEMANDA' as const,
        },
      ],
    },
  ],
};

const acessoLink = { tipo: 'link', id: 'coleta-1', credencial: 'segredo' };

describe('App', () => {
  let urlOriginal: string;
  const api = {
    consultar: vi.fn(() => of(fixtureDefinition)),
    consultarRascunho: vi.fn(() => of({ versaoId: 'versao-1', editavel: true, respostas: [] })),
    opcoes: vi.fn(() =>
      of([
        { id: 'opt-1', rotulo: 'Design', classificacao: 'COMUM' as const },
        { id: 'opt-2', rotulo: 'Não se aplica', classificacao: 'NAO_SE_APLICA' as const },
        { id: 'opt-3', rotulo: 'Produto', classificacao: 'COMUM' as const },
      ]),
    ),
    submeter: vi.fn(() => of({ formularioConcluido: true, participacaoCompleta: true })),
    consultarResposta: vi.fn(() => of<RespostaDefinitiva>({ versaoId: 'versao-1', respostas: [] })),
  };

  beforeEach(async () => {
    urlOriginal = window.location.href;
    window.history.replaceState(null, '', '/coletas/coleta-1/formulario#segredo');
    api.consultar.mockClear();
    api.opcoes.mockClear();
    api.consultarResposta.mockReset();
    api.submeter.mockReset();
    api.submeter.mockReturnValue(of({ formularioConcluido: true, participacaoCompleta: true }));
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), { provide: FormularioService, useValue: api }],
    }).compileComponents();
  });

  afterEach(() => window.history.replaceState(null, '', urlOriginal));

  it('loads the published questions and invite metadata', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(api.consultar).toHaveBeenCalledWith(acessoLink);
    expect(compiled.textContent).toContain('Conhecer a equipe');
    expect(compiled.textContent).toContain('Identificada');
    expect(compiled.querySelector('input[type="text"]')).toBeTruthy();
    expect(compiled.querySelector('select')).toBeTruthy();
    expect(api.consultarResposta).not.toHaveBeenCalled();
  });

  it('loads definitive answers in read-only mode, resolving labels of on-demand options', async () => {
    const [formulario] = fixtureDefinition.formularios;
    api.consultar.mockReturnValueOnce(
      of({
        ...fixtureDefinition,
        participacaoCompleta: true,
        formularios: [{ ...formulario, formularioConcluido: true }],
      }),
    );
    api.consultarResposta.mockReturnValueOnce(
      of({
        versaoId: 'versao-1',
        respostas: [
          { campoId: 'texto-1', valor: 'Texto enviado\nSegunda linha' },
          { campoId: 'opcoes-1', opcaoIds: ['opt-2'] },
        ],
      }),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(api.consultarResposta).toHaveBeenCalledWith(acessoLink, 'form-1');
    expect(api.opcoes).toHaveBeenCalledWith(acessoLink, 'form-1', 'opcoes-1');
    expect(root.querySelector('.resposta-textual')?.textContent).toBe(
      'Texto enviado\nSegunda linha',
    );
    expect(root.textContent).toContain('Não se aplica');
    expect(root.textContent).not.toContain('opt-2');
    expect(root.querySelector('input, textarea, select, .submit-button')).toBeNull();
  });

  it('keeps completion visible and allows a retry when definitive answers fail to load', async () => {
    const [formulario] = fixtureDefinition.formularios;
    api.consultar.mockReturnValueOnce(
      of({
        ...fixtureDefinition,
        formularios: [{ ...formulario, formularioConcluido: true }],
      }),
    );
    api.consultarResposta.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 503 })),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Formulário concluído');
    expect(root.textContent).toContain('Não foi possível carregar as respostas enviadas');
    expect(root.textContent).not.toContain('Sem resposta');
    root.querySelector<HTMLButtonElement>('app-resposta-definitiva button')!.click();
    await fixture.whenStable();

    expect(api.consultarResposta).toHaveBeenCalledTimes(2);
    expect(root.textContent).toContain('Sem resposta');
  });

  it('preserves the invitation fragment so the page can reopen after a reload', async () => {
    const firstLoad = TestBed.createComponent(App);
    firstLoad.detectChanges();
    await firstLoad.whenStable();
    firstLoad.destroy();

    expect(window.location.hash).toBe('#segredo');

    const secondLoad = TestBed.createComponent(App);
    secondLoad.detectChanges();
    await secondLoad.whenStable();

    expect(api.consultar).toHaveBeenCalledTimes(2);
    expect(api.consultar).toHaveBeenNthCalledWith(2, acessoLink);
    expect((secondLoad.nativeElement as HTMLElement).textContent).toContain('Conhecer a equipe');
  });

  it('loads on-demand choices only after interaction and shows a failed load as an error', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.opcoes).not.toHaveBeenCalled();
    (fixture.nativeElement as HTMLElement)
      .querySelector('select')
      ?.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.opcoes).toHaveBeenCalledWith(acessoLink, 'form-1', 'opcoes-1');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Não se aplica');
  });

  it('submits only this form and reflects the progress returned by the API', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '#field-texto-1',
    )!;
    input.value = 'Resposta válida';
    input.dispatchEvent(new Event('input'));
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>(
      'select',
    )!;
    select.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    fixture.detectChanges();
    select.value = 'opt-2';
    select.dispatchEvent(new Event('change'));
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('.submit-button')!
      .click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.submeter).toHaveBeenCalledWith(acessoLink, 'form-1', 'versao-1', [
      { campoId: 'texto-1', valor: 'Resposta válida' },
      { campoId: 'opcoes-1', opcaoIds: ['opt-2'] },
    ]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Participação concluída');
  });

  it('maps a rejected field to an error and preserves its typed value', async () => {
    api.submeter.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { pendencias: [{ campoId: 'texto-1', motivo: 'CAMPO_OBRIGATORIO' }] },
          }),
      ),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#field-texto-1')!;
    input.value = 'Texto que deve permanecer';
    input.dispatchEvent(new Event('input'));
    const select = root.querySelector<HTMLSelectElement>('select')!;
    select.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    fixture.detectChanges();
    select.value = 'opt-1';
    select.dispatchEvent(new Event('change'));
    root.querySelector<HTMLButtonElement>('.submit-button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('#field-error-texto-1')?.textContent).toContain(
      'precisa ser revisada',
    );
    expect(input.value).toBe('Texto que deve permanecer');
  });

  it('reconciles a submission conflict with the refreshed invitation state', async () => {
    api.submeter.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    api.consultar.mockReturnValueOnce(of(fixtureDefinition)).mockReturnValueOnce(
      of({
        ...fixtureDefinition,
        estadoParticipacao: 'ENCERRADA',
      }),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#field-texto-1')!;
    input.value = 'Resposta válida';
    input.dispatchEvent(new Event('input'));
    const select = root.querySelector<HTMLSelectElement>('select')!;
    select.dispatchEvent(new Event('focus'));
    await fixture.whenStable();
    fixture.detectChanges();
    select.value = 'opt-1';
    select.dispatchEvent(new Event('change'));
    root.querySelector<HTMLButtonElement>('.submit-button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.consultar).toHaveBeenCalledTimes(2);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Esta coleta foi encerrada',
    );
    expect((fixture.nativeElement as HTMLElement).querySelector('.submit-button')).toBeNull();
  });

  it('loads options on interaction for non-combobox selection controls', async () => {
    api.consultar.mockReturnValueOnce(
      of({
        ...fixtureDefinition,
        formularios: [
          {
            ...fixtureDefinition.formularios[0],
            campos: [
              {
                ...fixtureDefinition.formularios[0].campos[1],
                tipo: 'SELECAO_MULTIPLA',
                apresentacao: 'CAIXAS_SELECAO',
                disponibilizacao: 'SOB_DEMANDA',
                opcoes: undefined,
              },
            ],
          },
        ],
      }),
    );
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Carregar opções');
    expect(api.opcoes).not.toHaveBeenCalled();
    root.querySelector<HTMLButtonElement>('.load-options-button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.opcoes).toHaveBeenCalledWith(acessoLink, 'form-1', 'opcoes-1');
    expect(root.querySelectorAll('input[type="checkbox"]')).toHaveLength(3);
  });

  it('shows a generic message when there is no valid invitation', async () => {
    window.history.replaceState(null, '', '/');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Este convite não está disponível',
    );
  });
});
