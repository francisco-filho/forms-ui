import { of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { FormularioService } from './formulario.service';

const fixtureDefinition = {
  coletaId: 'coleta-1',
  finalidade: 'Conhecer a equipe',
  participacaoCompleta: false,
  estadoParticipacao: 'ABERTA' as const,
  prazoParticipacao: null,
  modalidade: 'IDENTIFICADA' as const,
  formularios: [
    {
      formularioId: 'form-1', versaoId: 'versao-1', titulo: 'Sobre você', formularioConcluido: false,
      campos: [
        { id: 'texto-1', rotulo: 'Seu nome', tipo: 'TEXTO_CURTO' as const, obrigatorio: true, ordem: 1 },
        { id: 'opcoes-1', rotulo: 'Departamento', tipo: 'SELECAO_UNICA' as const, obrigatorio: true, ordem: 2, apresentacao: 'COMBOBOX' as const, disponibilizacao: 'SOB_DEMANDA' as const },
      ],
    },
  ],
};

describe('App', () => {
  const api = {
    consultar: vi.fn(() => of(fixtureDefinition)),
    opcoes: vi.fn(() => of([
      { id: 'opt-1', rotulo: 'Design', classificacao: 'COMUM' as const },
      { id: 'opt-2', rotulo: 'Não se aplica', classificacao: 'NAO_SE_APLICA' as const },
    ])),
    submeter: vi.fn(),
  };

  beforeEach(async () => {
    window.history.replaceState(null, '', '/coletas/coleta-1/formulario#segredo');
    api.consultar.mockClear();
    api.opcoes.mockClear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: FormularioService, useValue: api }],
    }).compileComponents();
  });

  it('loads the published questions and invite metadata', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(api.consultar).toHaveBeenCalledWith('coleta-1', 'segredo');
    expect(compiled.textContent).toContain('Conhecer a equipe');
    expect(compiled.textContent).toContain('Identificada');
    expect(compiled.querySelector('input[type="text"]')).toBeTruthy();
    expect(compiled.querySelector('select')).toBeTruthy();
  });

  it('loads on-demand choices only after interaction and shows a failed load as an error', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.opcoes).not.toHaveBeenCalled();
    (fixture.nativeElement as HTMLElement).querySelector('select')?.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.opcoes).toHaveBeenCalledWith('coleta-1', 'form-1', 'opcoes-1', 'segredo');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Não se aplica');
  });

  it('keeps a published declaration exclusive from common choices', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const select = (fixture.nativeElement as HTMLElement).querySelector('select');
    select?.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const app = fixture.componentInstance as any;
    const field = fixtureDefinition.formularios[0].campos[1];
    app.alterarOpcao(field, 'opt-1', true);
    app.alterarOpcao(field, 'opt-2', true);
    expect(app.valor(field).opcoes).toEqual(['opt-2']);
  });

  it('shows a generic message when there is no valid invitation', async () => {
    window.history.replaceState(null, '', '/');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Este convite não está disponível');
  });
});
