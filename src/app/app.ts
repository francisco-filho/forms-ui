import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, NgTemplateOutlet, DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Observable, Subject, distinctUntilChanged, filter, map, startWith, takeUntil } from 'rxjs';
import {
  AcessoConvite,
  Campo,
  FormularioService,
  DefinicaoConvite,
  FormularioPublicado,
  Opcao,
  ValorResposta,
  RascunhoFormulario,
  mensagemErroConvite,
} from './formulario.service';
import { RespostaDefinitivaView } from './resposta-definitiva';
import { SessaoService } from './sessao.service';

type EstadoRascunho = 'carregando' | 'erro' | 'editavel' | 'somente-leitura';
type ValorCampo = { texto: string; opcoes: string[] };
const CONVITE_INDISPONIVEL = mensagemErroConvite(null);

@Component({
  selector: 'app-root',
  imports: [DatePipe, NgTemplateOutlet, RespostaDefinitivaView],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly formulariosApi = inject(FormularioService);
  private readonly sessao = inject(SessaoService);
  private readonly injector = inject(Injector);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mudouAcesso = new Subject<void>();
  private readonly mudouFormulario = new Subject<void>();
  private readonly edicoes = new Map<string, string>();
  protected readonly acesso = signal<AcessoConvite | null>(null);
  protected readonly entradaUrl = this.sessao.entradaPara('convites-recebidos');
  protected readonly semSessao = signal(false);
  protected readonly podeReconsultar = signal(false);
  protected readonly definicao = signal<DefinicaoConvite | null>(null);
  protected readonly formularioAtivoId = signal<string | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal('');
  protected readonly encerrada = computed(
    () => this.definicao()?.estadoParticipacao === 'ENCERRADA',
  );
  protected readonly gravacao = signal<'rascunho' | 'resposta' | null>(null);
  protected readonly rascunho = signal<EstadoRascunho>('carregando');
  protected readonly aviso = signal('');
  protected readonly errosCampos = signal<Record<string, string>>({});
  protected readonly respostas = signal<Record<string, Record<string, ValorCampo>>>({});
  protected readonly opcoesRemotas = signal<
    Record<string, { opcoes: Opcao[]; carregando: boolean; erro: boolean }>
  >({});

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        startWith(null),
        map(() => this.lerAcesso()),
        distinctUntilChanged(
          (a, b) =>
            a?.tipo === b?.tipo &&
            a?.id === b?.id &&
            (a?.tipo !== 'link' || (b?.tipo === 'link' && a.credencial === b.credencial)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acesso) => this.abrirAcesso(acesso));
    this.sessao.revalidar.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const acesso = this.acesso();
      if (acesso?.tipo === 'sessao') this.abrirAcesso({ ...acesso });
    });
  }

  private abrirAcesso(acesso: AcessoConvite | null): void {
    this.limparDados();
    this.acesso.set(acesso);
    this.semSessao.set(false);
    this.carregarDefinicao();
  }

  private lerAcesso(): AcessoConvite | null {
    const rota = this.rota.snapshot;
    if (rota.data['porSessao'] === true) {
      const id = rota.paramMap.get('conviteId');
      return id ? { tipo: 'sessao', id } : null;
    }
    const legado = this.documento.location.pathname.match(/\/coletas\/([^/]+)\/formulario\/?$/);
    try {
      const id = rota.paramMap.get('coletaId') ?? (legado ? decodeURIComponent(legado[1]) : '');
      const credencial = rota.routeConfig
        ? rota.fragment
        : decodeURIComponent(this.documento.location.hash.slice(1));
      return id && credencial ? { tipo: 'link', id, credencial } : null;
    } catch {
      return null;
    }
  }

  protected get formularios(): FormularioPublicado[] {
    return this.definicao()?.formularios ?? [];
  }

  protected get formularioAtivo(): FormularioPublicado | undefined {
    return this.formularios.find(
      (formulario) => formulario.formularioId === this.formularioAtivoId(),
    );
  }

  protected get somenteLeitura(): boolean {
    return (
      this.definicao()?.estadoParticipacao !== 'ABERTA' ||
      !!this.formularioAtivo?.formularioConcluido ||
      this.rascunho() !== 'editavel'
    );
  }

  protected formulariosConcluidos(): number {
    return this.formularios.filter((formulario) => formulario.formularioConcluido).length;
  }

  protected moverAba(evento: Event, indice: number, direcao: number): void {
    evento.preventDefault();
    if (this.gravacao()) return;
    const destino = (indice + direcao + this.formularios.length) % this.formularios.length;
    const id = this.formularios[destino]?.formularioId;
    if (id) {
      this.selecionarFormulario(id);
      this.documento.getElementById(`tab-${id}`)?.focus();
    }
  }

  protected tipoPergunta(tipo: string): string {
    return (
      (
        {
          TEXTO_CURTO: 'Texto curto',
          TEXTO_AMPLO: 'Texto longo',
          SELECAO_UNICA: 'Seleção única',
          SELECAO_MULTIPLA: 'Seleção múltipla',
        } as Record<string, string>
      )[tipo] ?? ''
    );
  }

  protected selecionarFormulario(formularioId: string): void {
    if (this.gravacao() || this.formularioAtivoId() === formularioId) return;
    this.definirFormulario(formularioId);
    this.aviso.set('');
    this.consultarRascunho();
  }

  protected valor(campo: Campo): ValorCampo {
    return (
      this.respostas()[this.formularioAtivoId() ?? '']?.[campo.id] ?? { texto: '', opcoes: [] }
    );
  }

  protected lerTexto(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected lerMarcado(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected alterarTexto(campo: Campo, texto: string): void {
    this.atualizarValor(campo, { ...this.valor(campo), texto });
  }

  protected alterarOpcao(campo: Campo, opcaoId: string, selecionado: boolean): void {
    const atuais = this.valor(campo).opcoes;
    const opcao = this.opcoesPara(campo).find((item) => item.id === opcaoId);
    const declaracao = opcao?.classificacao !== 'COMUM';
    const novo = selecionado
      ? declaracao || campo.tipo === 'SELECAO_UNICA'
        ? [opcaoId]
        : [...atuais.filter((id) => this.classificacaoOpcao(campo, id) === 'COMUM'), opcaoId]
      : atuais.filter((id) => id !== opcaoId);
    this.atualizarValor(campo, { ...this.valor(campo), opcoes: [...new Set(novo)] });
  }

  protected atualizarSelecao(campo: Campo, event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    const selecionadas = Array.from(select.selectedOptions, (option) => option.value).filter(
      Boolean,
    );
    const especiais = selecionadas.filter((id) => this.classificacaoOpcao(campo, id) !== 'COMUM');
    this.atualizarValor(campo, {
      ...this.valor(campo),
      opcoes: especiais.length ? especiais.slice(0, 1) : selecionadas,
    });
  }

  protected aoInteragirComOpcoes(campo: Campo): void {
    const formularioId = this.formularioAtivoId();
    const acesso = this.acesso();
    if (
      !acesso ||
      !formularioId ||
      campo.disponibilizacao !== 'SOB_DEMANDA' ||
      this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]
    )
      return;
    const chave = this.chaveOpcao(formularioId, campo.id);
    this.opcoesRemotas.update((atuais) => ({
      ...atuais,
      [chave]: { opcoes: [], carregando: true, erro: false },
    }));
    this.noFormularioAtual(this.formulariosApi.opcoes(acesso, formularioId, campo.id)).subscribe({
      next: (opcoes) =>
        this.opcoesRemotas.update((atuais) => ({
          ...atuais,
          [chave]: { opcoes, carregando: false, erro: false },
        })),
      error: (erro: unknown) => {
        if (!this.tratarAcessoRecusado(erro))
          this.opcoesRemotas.update((atuais) => ({
            ...atuais,
            [chave]: { opcoes: [], carregando: false, erro: true },
          }));
      },
    });
  }

  protected tentarOpcoesNovamente(campo: Campo): void {
    const formularioId = this.formularioAtivoId();
    if (!formularioId) return;
    this.opcoesRemotas.update((atuais) => {
      const { [this.chaveOpcao(formularioId, campo.id)]: _, ...resto } = atuais;
      return resto;
    });
    this.aoInteragirComOpcoes(campo);
  }

  protected opcoesPara(campo: Campo): Opcao[] {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return campo.opcoes ?? [];
    const formularioId = this.formularioAtivoId() ?? '';
    return this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]?.opcoes ?? [];
  }

  protected statusOpcoes(campo: Campo): 'carregando' | 'erro' | 'pronto' | 'aguardando' {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return 'pronto';
    const estado = this.opcoesRemotas()[this.chaveOpcao(this.formularioAtivoId() ?? '', campo.id)];
    return estado?.carregando
      ? 'carregando'
      : estado?.erro
        ? 'erro'
        : estado
          ? 'pronto'
          : 'aguardando';
  }

  protected limiteSelecao(campo: Campo): string {
    const limites = [
      campo.minimoSelecoes ? `mínimo ${campo.minimoSelecoes}` : '',
      campo.maximoSelecoes ? `máximo ${campo.maximoSelecoes}` : '',
    ].filter(Boolean);
    return limites.join(' · ');
  }

  private classificacaoOpcao(campo: Campo, id: string): string | undefined {
    return this.opcoesPara(campo).find((opcao) => opcao.id === id)?.classificacao;
  }

  private chaveOpcao(formularioId: string, campoId: string): string {
    return `${formularioId}:${campoId}`;
  }

  private atualizarValor(campo: Campo, valor: ValorCampo): void {
    const formulario = this.formularioAtivo;
    if (!formulario || this.somenteLeitura || this.gravacao()) return;
    const formularioId = formulario.formularioId;
    this.edicoes.set(formularioId, formulario.versaoId);
    this.respostas.update((atuais) => ({
      ...atuais,
      [formularioId]: { ...atuais[formularioId], [campo.id]: valor },
    }));
  }

  protected carregarDefinicao(): void {
    const acesso = this.acesso();
    this.podeReconsultar.set(false);
    if (!acesso) {
      this.erro.set(CONVITE_INDISPONIVEL);
      this.carregando.set(false);
      return;
    }
    this.mudouFormulario.next();
    this.carregando.set(true);
    this.erro.set('');
    this.noAcessoAtual(this.formulariosApi.consultar(acesso)).subscribe({
      next: (definicao) => {
        this.aplicarDefinicao(definicao);
        this.carregando.set(false);
        this.consultarRascunho();
      },
      error: (erro: unknown) => this.falhaDefinicao(erro),
    });
  }

  private aplicarDefinicao(definicao: DefinicaoConvite): void {
    this.definicao.set(definicao);
    const atual = this.formularioAtivo;
    this.definirFormulario(atual?.formularioId ?? definicao.formularios[0]?.formularioId ?? null);
  }

  private definirFormulario(id: string | null): void {
    this.mudouFormulario.next();
    this.formularioAtivoId.set(id);
    this.rascunho.set('carregando');
    this.opcoesRemotas.set({});
    this.errosCampos.set({});
  }

  protected consultarRascunho(): void {
    const acesso = this.acesso();
    const formulario = this.formularioAtivo;
    if (!acesso || !formulario || formulario.formularioConcluido) return;
    this.rascunho.set('carregando');
    this.noFormularioAtual(
      this.formulariosApi.consultarRascunho(acesso, formulario.formularioId),
    ).subscribe({
      next: (rascunho) => this.aplicarRascunho(formulario, rascunho),
      error: (erro: unknown) => {
        if (erro instanceof HttpErrorResponse && erro.status === 404) {
          this.confirmarAusenciaDeRascunho(acesso, formulario);
        } else if (!this.tratarAcessoRecusado(erro)) {
          this.rascunho.set('erro');
        }
      },
    });
  }

  private confirmarAusenciaDeRascunho(
    acesso: AcessoConvite,
    formulario: FormularioPublicado,
  ): void {
    this.noFormularioAtual(this.formulariosApi.consultar(acesso)).subscribe({
      next: (definicao) => {
        const atual = definicao.formularios.find(
          ({ formularioId }) => formularioId === formulario.formularioId,
        );
        if (!atual || atual.versaoId !== formulario.versaoId) {
          this.falhaDefinicao(new HttpErrorResponse({ status: 404 }));
          return;
        }
        this.definicao.set(definicao);
        if (!atual.formularioConcluido)
          this.aplicarRascunho(atual, {
            versaoId: atual.versaoId,
            respostas: [],
            editavel: definicao.estadoParticipacao === 'ABERTA',
          });
      },
      error: (erro: unknown) => this.falhaDefinicao(erro),
    });
  }

  private aplicarRascunho(formulario: FormularioPublicado, rascunho: RascunhoFormulario): void {
    if (
      rascunho?.versaoId !== formulario.versaoId ||
      typeof rascunho.editavel !== 'boolean' ||
      !Array.isArray(rascunho.respostas)
    ) {
      this.rascunho.set('erro');
      return;
    }
    const editavel = rascunho.editavel && this.definicao()?.estadoParticipacao === 'ABERTA';
    const id = formulario.formularioId;
    if (!editavel || this.edicoes.get(id) !== formulario.versaoId) {
      this.edicoes.delete(id);
      const valores = Object.fromEntries(
        rascunho.respostas.map(({ campoId, valor, opcaoIds }) => [
          campoId,
          {
            texto: valor ?? '',
            opcoes: opcaoIds ?? [],
          },
        ]),
      );
      this.respostas.update((atuais) => ({ ...atuais, [id]: valores }));
    }
    this.rascunho.set(editavel ? 'editavel' : 'somente-leitura');
    for (const campo of formulario.campos) {
      if (this.valor(campo).opcoes.length) this.aoInteragirComOpcoes(campo);
    }
  }

  private falhaDefinicao(erro: unknown): void {
    if (this.tratarAcessoRecusado(erro)) return;
    this.definicao.set(null);
    this.erro.set(
      this.acesso()?.tipo === 'sessao' && erro instanceof HttpErrorResponse && erro.status === 400
        ? 'Este convite não está disponível.'
        : mensagemErroConvite(erro),
    );
    this.podeReconsultar.set(
      !(erro instanceof HttpErrorResponse) || erro.status === 0 || erro.status >= 500,
    );
    this.carregando.set(false);
  }

  private tratarAcessoRecusado(erro: unknown): boolean {
    if (
      this.acesso()?.tipo !== 'sessao' ||
      !(erro instanceof HttpErrorResponse) ||
      (erro.status !== 401 && erro.status !== 404)
    )
      return false;
    this.limparDados();
    this.semSessao.set(erro.status === 401);
    this.podeReconsultar.set(false);
    this.erro.set(
      erro.status === 401
        ? 'Entre novamente para acessar seus convites recebidos.'
        : 'Este convite não está disponível.',
    );
    this.carregando.set(false);
    if (this.semSessao()) this.focar('entrada-convite');
    return true;
  }

  protected acessoRecusado(evento: {
    acesso: AcessoConvite;
    formularioId: string;
    erro: HttpErrorResponse;
  }): void {
    if (evento.acesso === this.acesso() && evento.formularioId === this.formularioAtivoId()) {
      this.tratarAcessoRecusado(evento.erro);
    }
  }

  private limparDados(): void {
    this.mudouAcesso.next();
    this.definicao.set(null);
    this.definirFormulario(null);
    this.respostas.set({});
    this.edicoes.clear();
    this.gravacao.set(null);
    this.aviso.set('');
  }

  private noAcessoAtual<T>(origem: Observable<T>): Observable<T> {
    return origem.pipe(takeUntil(this.mudouAcesso), takeUntilDestroyed(this.destroyRef));
  }

  private noFormularioAtual<T>(origem: Observable<T>): Observable<T> {
    return this.noAcessoAtual(origem.pipe(takeUntil(this.mudouFormulario)));
  }

  protected submeter(): void {
    const acesso = this.acesso();
    const formulario = this.formularioAtivo;
    if (!acesso || !formulario || this.somenteLeitura || this.gravacao()) return;
    this.aviso.set('');
    const erros = this.validar(formulario);
    this.errosCampos.set(erros);
    if (Object.keys(erros).length) {
      this.aviso.set('Revise as perguntas indicadas antes de enviar.');
      this.focar(`field-error-${Object.keys(erros)[0]}`);
      return;
    }

    this.gravacao.set('resposta');
    this.noAcessoAtual(
      this.formulariosApi.submeter(
        acesso,
        formulario.formularioId,
        formulario.versaoId,
        this.valoresDoFormulario(formulario),
      ),
    ).subscribe({
      next: (resultado) => {
        this.definicao.update((definicao) =>
          definicao
            ? {
                ...definicao,
                participacaoCompleta: resultado.participacaoCompleta,
                formularios: definicao.formularios.map((item) =>
                  item.formularioId === formulario.formularioId
                    ? { ...item, formularioConcluido: resultado.formularioConcluido }
                    : item,
                ),
              }
            : definicao,
        );
        this.edicoes.delete(formulario.formularioId);
        this.gravacao.set(null);
        this.errosCampos.set({});
        this.aviso.set('Formulário enviado com sucesso.');
      },
      error: (erro: unknown) => this.falhaGravacao(erro),
    });
  }

  protected salvarRascunho(): void {
    const acesso = this.acesso();
    const formulario = this.formularioAtivo;
    if (!acesso || !formulario || this.somenteLeitura || this.gravacao()) return;
    this.aviso.set('');
    this.errosCampos.set({});
    this.gravacao.set('rascunho');
    this.noAcessoAtual(
      this.formulariosApi.salvarRascunho(
        acesso,
        formulario.formularioId,
        formulario.versaoId,
        this.valoresDoFormulario(formulario),
      ),
    ).subscribe({
      next: () => {
        this.edicoes.delete(formulario.formularioId);
        this.gravacao.set(null);
        this.aviso.set('Rascunho salvo. O formulário ainda não foi enviado.');
      },
      error: (erro: unknown) => this.falhaGravacao(erro),
    });
  }

  private valoresDoFormulario(formulario: FormularioPublicado): ValorResposta[] {
    const valores = this.respostas()[formulario.formularioId] ?? {};
    return formulario.campos.flatMap<ValorResposta>((campo) => {
      const valor = valores[campo.id];
      if (!valor) return [];
      if (campo.tipo.startsWith('TEXTO'))
        return valor.texto.trim() ? [{ campoId: campo.id, valor: valor.texto }] : [];
      return valor.opcoes.length ? [{ campoId: campo.id, opcaoIds: valor.opcoes }] : [];
    });
  }

  private falhaGravacao(erro: unknown): void {
    this.gravacao.set(null);
    if (this.tratarAcessoRecusado(erro)) return;
    if (erro instanceof HttpErrorResponse && erro.status === 400) {
      const pendencias = this.mapearPendencias(erro);
      this.errosCampos.set(pendencias);
      const primeiro = Object.keys(pendencias)[0];
      if (primeiro) this.focar(`field-error-${primeiro}`);
      this.aviso.set(
        'O preenchimento não foi aceito. Revise as perguntas indicadas; os valores foram mantidos.',
      );
    } else if (erro instanceof HttpErrorResponse && erro.status === 403) {
      this.aviso.set('A operação foi recusada. Nenhuma alteração foi confirmada.');
    } else {
      this.aviso.set(
        'A operação não foi confirmada. Confira o estado atualizado do formulário antes de continuar.',
      );
      this.carregarDefinicao();
    }
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), { injector: this.injector });
  }

  protected descricaoErro(campoId: string): string | null {
    return this.erroCampo(campoId) ? `field-error-${campoId}` : null;
  }

  protected erroCampo(campoId: string): string {
    return this.errosCampos()[campoId] ?? '';
  }

  private validar(formulario: FormularioPublicado): Record<string, string> {
    const erros: Record<string, string> = {};
    const valores = this.respostas()[formulario.formularioId] ?? {};
    for (const campo of formulario.campos) {
      const resposta = valores[campo.id];
      if (campo.tipo.startsWith('TEXTO')) {
        const texto = resposta?.texto ?? '';
        if (campo.obrigatorio && !texto.trim()) erros[campo.id] = 'Esta pergunta é obrigatória.';
        else if (campo.tipo === 'TEXTO_CURTO' && /[\r\n]/.test(texto))
          erros[campo.id] = 'Use apenas uma linha nesta resposta.';
        continue;
      }
      const escolhas = resposta?.opcoes ?? [];
      const opcoes = this.opcoesParaCampo(formulario.formularioId, campo);
      const especiais = escolhas.filter(
        (id) => opcoes.find((opcao) => opcao.id === id)?.classificacao !== 'COMUM',
      );
      if (especiais.length > 1 || (especiais.length && escolhas.length > 1)) {
        erros[campo.id] = 'Uma declaração deve ser selecionada sozinha.';
      } else if (campo.obrigatorio && !escolhas.length) {
        erros[campo.id] = 'Escolha uma opção para continuar.';
      } else if (campo.tipo === 'SELECAO_UNICA' && escolhas.length > 1) {
        erros[campo.id] = 'Escolha apenas uma opção.';
      } else if (escolhas.some((id) => !opcoes.some((opcao) => opcao.id === id))) {
        erros[campo.id] = 'Uma opção selecionada não está mais disponível.';
      } else if (escolhas.length && !especiais.length) {
        const minimo =
          campo.minimoSelecoes ?? (campo.obrigatorio && campo.tipo === 'SELECAO_MULTIPLA' ? 1 : 0);
        if (escolhas.length < minimo)
          erros[campo.id] = `Selecione pelo menos ${minimo} opção(ões).`;
        else if (campo.maximoSelecoes && escolhas.length > campo.maximoSelecoes)
          erros[campo.id] = `Selecione no máximo ${campo.maximoSelecoes} opção(ões).`;
      }
    }
    return erros;
  }

  private opcoesParaCampo(formularioId: string, campo: Campo): Opcao[] {
    if (campo.disponibilizacao !== 'SOB_DEMANDA') return campo.opcoes ?? [];
    return this.opcoesRemotas()[this.chaveOpcao(formularioId, campo.id)]?.opcoes ?? [];
  }

  private mapearPendencias(error: HttpErrorResponse): Record<string, string> {
    const corpo: unknown = error.error;
    if (
      !corpo ||
      typeof corpo !== 'object' ||
      !('pendencias' in corpo) ||
      !Array.isArray(corpo.pendencias)
    )
      return {};
    const pendencias: unknown[] = corpo.pendencias;
    const erros: Record<string, string> = {};
    const campos = new Set(this.formularioAtivo?.campos.map(({ id }) => id));
    for (const pendencia of pendencias) {
      if (
        pendencia &&
        typeof pendencia === 'object' &&
        'campoId' in pendencia &&
        typeof pendencia.campoId === 'string' &&
        campos.has(pendencia.campoId)
      ) {
        erros[pendencia.campoId] = 'Esta resposta precisa ser revisada.';
      }
    }
    return erros;
  }
}
