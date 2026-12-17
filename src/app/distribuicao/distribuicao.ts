import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Observable, Subject, distinctUntilChanged, filter, map, startWith, takeUntil } from 'rxjs';
import { SessaoService } from '../sessao.service';
import {
  AcessoAdministracao,
  AcessoConsulta,
  AcessoDistribuicao,
  Destinatario,
  Distribuicao,
  DistribuicaoService,
  Modalidade,
  Participacao,
} from './distribuicao.service';
import { lerPendencias, validarParaEnvio } from './pendencias-distribuicao';

interface EmailEmEdicao {
  id: number;
  email: string;
}

type EstadoPagina =
  'carregando' | 'indisponivel' | 'erro' | 'pronta' | 'reconciliando' | 'incerta' | 'sem-sessao';
type Gravacao = 'salvando' | 'enviando' | 'administrando';
type CampoAdmin = 'prazo' | 'modalidade' | 'email';
type CampoConfiguracao = 'destinatarios' | 'prazo' | 'modalidade';
interface RetornoConsulta {
  mensagem: string;
  campoSalvo?: CampoConfiguracao;
  focarParticipacao?: boolean;
}
const rotulosParticipacao: Record<Participacao['estado'], string> = {
  EM_PREPARACAO: 'Em preparação',
  ABERTA: 'Aberta',
  ENCERRADA: 'Encerrada',
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const rotulosEnvio: Record<Destinatario['situacaoEnvio'], string> = {
  PENDENTE: 'Aguardando despacho',
  EM_DESPACHO: 'Despacho em processamento',
  ACEITO_SMTP: 'Aceito pelo servidor de e-mail',
  FALHA_DEFINITIVA: 'Falha definitiva no envio',
  NAO_CONFIRMADO: 'Envio não confirmado',
  NAO_DESPACHADO: 'Despacho não iniciado',
};

@Component({
  selector: 'app-distribuicao',
  templateUrl: './distribuicao.html',
  styleUrl: './distribuicao.css',
})
export class DistribuicaoPage implements OnInit {
  private readonly api = inject(DistribuicaoService);
  private readonly sessao = inject(SessaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly mudouAcesso = new Subject<void>();
  private readonly novaConsultaAcessos = new Subject<void>();
  private readonly camposEmail = viewChildren<ElementRef<HTMLInputElement>>('campoEmail');
  private readonly botaoAdicionar = viewChild<ElementRef<HTMLButtonElement>>('botaoAdicionar');
  private readonly confirmarFim = viewChild<ElementRef<HTMLButtonElement>>('confirmarFim');
  private readonly pedirFim = viewChild<ElementRef<HTMLButtonElement>>('pedirFim');
  private readonly entrada = viewChild<ElementRef<HTMLAnchorElement>>('entrada');
  private readonly estadoParticipacao = viewChild<ElementRef<HTMLElement>>('estadoParticipacao');
  private acesso: AcessoDistribuicao | null = null;
  private retornoPendente?: RetornoConsulta;
  private proximoId = 0;

  protected readonly porSessao = this.rota.snapshot.data['porSessao'] === true;
  protected readonly entradaUrl = this.sessao.entradaPara('minhas-coletas');
  protected readonly prazo = signal('');
  protected readonly modalidade = signal<Modalidade>('ANONIMA');
  protected readonly emailConsulta = signal('');
  protected readonly confirmarEncerramento = signal(false);
  protected readonly erroAdmin = signal<{ mensagem: string; campo?: CampoAdmin } | null>(null);
  protected readonly acessos = signal<AcessoConsulta[] | null>(null);
  protected readonly estadoAcessos = signal<'carregando' | 'erro' | 'pronto'>('carregando');
  protected readonly rotulosParticipacao = rotulosParticipacao;

  protected readonly estado = signal<EstadoPagina>('carregando');
  protected readonly distribuicao = signal<Distribuicao | null>(null);
  protected readonly rascunho = signal<readonly EmailEmEdicao[]>([]);
  protected readonly gravacao = signal<Gravacao | null>(null);
  private readonly aviso = signal('');
  protected readonly erro = signal('');
  protected readonly errosCampos = signal<ReadonlyMap<number, string>>(new Map());
  protected readonly rotulosEnvio = rotulosEnvio;
  protected readonly anuncio = computed(() => {
    if (this.estado() === 'carregando') return 'Carregando a distribuição…';
    if (this.estado() === 'reconciliando') return 'Consultando a situação da tentativa de envio…';
    if (this.gravacao() === 'salvando') return 'Salvando a lista…';
    if (this.gravacao() === 'enviando') return 'Enviando convites. Aguarde a confirmação…';
    if (this.gravacao() === 'administrando') return 'Aguardando confirmação da operação…';
    return this.aviso();
  });
  protected readonly emPreparacao = computed(
    () => this.distribuicao()?.situacao === 'EM_PREPARACAO',
  );
  protected readonly alterada = computed(() => {
    const salvos = this.distribuicao()?.destinatarios ?? [];
    const atuais = this.rascunho();
    return (
      atuais.length !== salvos.length ||
      atuais.some(({ email }, indice) => email !== salvos[indice].email)
    );
  });

  private readonly prazoNormalizado = computed(() => this.prazo().trim() || null);
  protected readonly prazoAlterado = computed(() => {
    const salvo = this.distribuicao()?.participacao;
    return !!salvo && this.prazoNormalizado() !== salvo.prazo;
  });
  protected readonly modalidadeAlterada = computed(() => {
    const salvo = this.distribuicao()?.participacao;
    return !!salvo && this.modalidade() !== salvo.modalidade;
  });
  protected readonly configuracaoAlterada = computed(
    () => this.alterada() || this.prazoAlterado() || this.modalidadeAlterada(),
  );

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        startWith(null),
        map(() => ({
          coletaId: this.rota.snapshot.paramMap.get('coletaId') ?? '',
          credencial: this.porSessao ? '' : (this.rota.snapshot.fragment ?? ''),
        })),
        distinctUntilChanged((a, b) => a.coletaId === b.coletaId && a.credencial === b.credencial),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ coletaId, credencial }) => {
        this.mudouAcesso.next();
        this.acesso = !uuid.test(coletaId)
          ? null
          : this.porSessao
            ? { tipo: 'sessao', coletaId }
            : credencial.trim()
              ? { tipo: 'link', coletaId, credencial }
              : null;
        this.limparDados();
        this.consultarEstado(false);
      });
    if (this.porSessao) {
      this.sessao.revalidar.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.mudouAcesso.next();
        this.limparDados();
        this.consultarEstado(false);
      });
    }
  }

  protected consultarNovamente(): void {
    const estado = this.estado();
    if (estado === 'erro' || estado === 'incerta') {
      this.consultarEstado(estado === 'incerta', this.retornoPendente);
    }
  }

  protected atualizarSituacao(): void {
    if (
      this.estado() === 'pronta' &&
      !this.gravacao() &&
      this.distribuicao()?.situacao === 'EM_ENVIO'
    ) {
      this.consultarEstado(true);
    }
  }

  private consultarEstado(reconciliar: boolean, retorno?: RetornoConsulta): void {
    this.limparRetorno();
    this.erroAdmin.set(null);
    this.gravacao.set(null);
    this.novaConsultaAcessos.next();
    if (!this.acesso) {
      this.marcarIndisponivel();
      return;
    }
    this.retornoPendente = retorno;
    this.estado.set(reconciliar ? 'reconciliando' : 'carregando');
    this.noAcessoAtual(this.api.consultar(this.acesso)).subscribe({
      next: (distribuicao) => {
        this.retornoPendente = undefined;
        this.aplicarDistribuicao(distribuicao, reconciliar, retorno?.campoSalvo);
        if (retorno) this.aviso.set(retorno.mensagem);
        if (retorno?.focarParticipacao) this.focar(this.estadoParticipacao);
      },
      error: (erro: unknown) => {
        if (this.tratarAcessoRecusado(erro)) return;
        if (erro instanceof HttpErrorResponse && erro.status === 400) {
          this.marcarIndisponivel();
        } else {
          this.estado.set(reconciliar ? 'incerta' : 'erro');
        }
      },
    });
  }

  private aplicarDistribuicao(
    distribuicao: Distribuicao,
    anunciarPreparo: boolean,
    campoSalvo?: CampoConfiguracao,
  ): void {
    const emPreparacao = distribuicao.situacao === 'EM_PREPARACAO';
    const manterEdicao = emPreparacao && this.emPreparacao();
    const manterDestinatarios = manterEdicao && campoSalvo !== 'destinatarios' && this.alterada();
    const manterPrazo = manterEdicao && campoSalvo !== 'prazo' && this.prazoAlterado();
    const manterModalidade =
      manterEdicao && campoSalvo !== 'modalidade' && this.modalidadeAlterada();
    this.distribuicao.set(distribuicao);
    const participacao = distribuicao.participacao;
    if (participacao) {
      if (!manterPrazo) this.prazo.set(participacao.prazo ?? '');
      if (!manterModalidade) this.modalidade.set(participacao.modalidade);
      this.confirmarEncerramento.set(false);
    }
    if (emPreparacao) {
      if (!manterDestinatarios) {
        this.rascunho.set(distribuicao.destinatarios.map(({ email }) => this.novoItem(email)));
      }
      if (anunciarPreparo)
        this.aviso.set('A consulta confirmou que a Coleta ainda está em preparação.');
    } else {
      this.rascunho.set([]);
      this.aviso.set(
        distribuicao.situacao === 'EM_ENVIO'
          ? 'Tentativa de envio em andamento.'
          : 'Tentativa de envio encerrada. Consulte a situação por destinatário.',
      );
    }
    this.estado.set('pronta');
    if (participacao && participacao.estado !== 'EM_PREPARACAO') this.consultarAcessos();
  }

  protected adicionar(): void {
    if (!this.podeEditar()) return;
    this.limparRetorno();
    const indice = this.rascunho().length;
    this.rascunho.update((itens) => [...itens, this.novoItem('')]);
    this.focarEditor(indice);
  }

  protected alterar(indice: number, email: string): void {
    if (!this.podeEditar()) return;
    this.aviso.set('');
    this.erro.set('');
    this.errosCampos.update((erros) => {
      const restantes = new Map(erros);
      restantes.delete(indice);
      return restantes;
    });
    this.rascunho.update((itens) =>
      itens.map((item, posicao) => (posicao === indice ? { ...item, email } : item)),
    );
  }

  protected remover(indice: number): void {
    if (!this.podeEditar()) return;
    this.limparRetorno();
    this.rascunho.update((itens) => itens.filter((_, posicao) => posicao !== indice));
    this.focarEditor(indice);
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    const acesso = this.acesso;
    if (!acesso || !this.podeEditar() || !this.alterada()) return;
    const emails = this.rascunho().map(({ email }) => email);
    this.limparRetorno();
    this.gravacao.set('salvando');
    this.noAcessoAtual(this.api.salvar(acesso, emails)).subscribe({
      next: () => {
        this.gravacao.set(null);
        if (acesso.tipo === 'sessao') {
          this.consultarEstado(false, {
            mensagem: 'Lista salva. Nenhum convite foi enviado.',
            campoSalvo: 'destinatarios',
          });
          return;
        }
        this.distribuicao.set({
          situacao: 'EM_PREPARACAO',
          destinatarios: emails.map((email) => ({ email, situacaoEnvio: 'PENDENTE' })),
        });
        this.aviso.set('Lista salva. Nenhum convite foi enviado.');
      },
      error: (erro: unknown) =>
        this.tratarFalhaDeGravacao(erro, emails.length, 'Revise os destinatários antes de salvar.'),
    });
  }

  protected enviar(): void {
    const acesso = this.acesso;
    const distribuicao = this.distribuicao();
    if (!acesso || !distribuicao || !this.podeEditar() || this.configuracaoAlterada()) return;

    this.limparRetorno();
    const emails = distribuicao.destinatarios.map(({ email }) => email);
    const pendencias = validarParaEnvio(emails);
    if (pendencias.geral) {
      this.errosCampos.set(pendencias.campos);
      this.erro.set(pendencias.geral);
      return;
    }

    this.gravacao.set('enviando');
    this.noAcessoAtual(this.api.enviar(acesso)).subscribe({
      next: (resultado) => {
        this.gravacao.set(null);
        this.aplicarDistribuicao(resultado, false);
      },
      error: (erro: unknown) =>
        this.tratarFalhaDeGravacao(
          erro,
          emails.length,
          'Não foi possível iniciar o envio. Revise a distribuição.',
        ),
    });
  }

  private tratarFalhaDeGravacao(erro: unknown, total: number, mensagemPadrao: string): void {
    this.gravacao.set(null);
    if (this.tratarAcessoRecusado(erro)) return;
    if (this.porSessao && erro instanceof HttpErrorResponse && erro.status === 403) {
      this.erro.set('A operação foi recusada. Nenhuma alteração foi confirmada.');
    } else if (erro instanceof HttpErrorResponse && erro.status === 400) {
      const pendencias = lerPendencias(erro.error, total);
      this.errosCampos.set(pendencias.campos);
      this.erro.set(pendencias.geral || mensagemPadrao);
    } else {
      // Um conflito ou erro sem confirmação pode ter deixado a lista ou a tentativa em outro estado.
      this.consultarEstado(true);
    }
  }

  protected definirModalidade(valor: string): void {
    if (valor === 'ANONIMA' || valor === 'IDENTIFICADA') this.modalidade.set(valor);
  }

  protected salvarPrazo(): void {
    const acesso = this.administracaoAtual();
    if (!acesso || !this.podeEditar() || !this.prazoAlterado()) return;
    this.gravarAdmin(
      this.api.salvarPrazo(acesso, this.prazoNormalizado()),
      'Prazo salvo.',
      'prazo',
    );
  }

  protected salvarModalidade(): void {
    const acesso = this.administracaoAtual();
    if (!acesso || !this.podeEditar() || !this.modalidadeAlterada()) return;
    this.gravarAdmin(
      this.api.salvarModalidade(acesso, this.modalidade()),
      'Modalidade salva.',
      'modalidade',
    );
  }

  protected confirmarFimDaParticipacao(confirmar: boolean): void {
    if (!this.administracaoAtual() || this.distribuicao()?.participacao?.estado !== 'ABERTA')
      return;
    this.confirmarEncerramento.set(confirmar);
    this.focar(confirmar ? this.confirmarFim : this.pedirFim);
  }

  protected encerrar(): void {
    const acesso = this.administracaoAtual();
    if (
      !acesso ||
      this.distribuicao()?.participacao?.estado !== 'ABERTA' ||
      !this.confirmarEncerramento()
    )
      return;
    this.gravarAdmin(this.api.encerrar(acesso), 'Encerramento confirmado.', undefined, false, true);
  }

  protected consultarAcessos(): void {
    const acesso = this.acesso;
    if (acesso?.tipo !== 'sessao') return;
    this.novaConsultaAcessos.next();
    this.acessos.set(null);
    this.estadoAcessos.set('carregando');
    this.noAcessoAtual(
      this.api.listarAcessos(acesso).pipe(takeUntil(this.novaConsultaAcessos)),
    ).subscribe({
      next: (acessos) => {
        this.acessos.set(acessos);
        this.estadoAcessos.set('pronto');
      },
      error: (erro: unknown) => {
        if (!this.tratarAcessoRecusado(erro)) this.estadoAcessos.set('erro');
      },
    });
  }

  protected conceder(): void {
    const acesso = this.administracaoAtual();
    const email = this.emailConsulta().trim();
    const estado = this.distribuicao()?.participacao?.estado;
    if (
      !acesso ||
      this.estadoAcessos() !== 'pronto' ||
      !email ||
      (estado !== 'ABERTA' && estado !== 'ENCERRADA')
    )
      return;
    this.gravarAdmin(
      this.api.conceder(acesso, email),
      (situacao) => {
        this.emailConsulta.set('');
        return `Envio do acesso: ${rotulosEnvio[situacao]}. A aceitação não confirma entrega.`;
      },
      'email',
      true,
    );
  }

  protected revogar(acessoId: string): void {
    const acesso = this.administracaoAtual();
    if (!acesso || !this.acessos()?.some((item) => item.acessoId === acessoId)) return;
    this.gravarAdmin(this.api.revogar(acesso, acessoId), 'Acesso revogado.', undefined, true);
  }

  private administracaoAtual(): AcessoAdministracao | null {
    return this.acesso?.tipo === 'sessao' && this.estado() === 'pronta' && !this.gravacao()
      ? this.acesso
      : null;
  }

  private gravarAdmin<T>(
    operacao: Observable<T>,
    sucesso: string | ((resultado: T) => string),
    campo?: CampoAdmin,
    apenasAcessos = false,
    focarParticipacao = false,
  ): void {
    this.limparRetorno();
    this.erroAdmin.set(null);
    this.gravacao.set('administrando');
    this.noAcessoAtual(operacao).subscribe({
      next: (resultado) => {
        this.gravacao.set(null);
        const mensagem = typeof sucesso === 'function' ? sucesso(resultado) : sucesso;
        if (apenasAcessos) {
          this.aviso.set(mensagem);
          this.consultarAcessos();
        } else {
          this.consultarEstado(true, {
            mensagem,
            campoSalvo: campo === 'email' ? undefined : campo,
            focarParticipacao,
          });
        }
      },
      error: (erro: unknown) => {
        this.gravacao.set(null);
        if (this.tratarAcessoRecusado(erro)) return;
        if (erro instanceof HttpErrorResponse && erro.status === 400) {
          this.erroAdmin.set({
            mensagem: 'Revise o valor informado. A alteração não foi aceita.',
            campo,
          });
        } else if (erro instanceof HttpErrorResponse && erro.status === 403) {
          this.erroAdmin.set({
            mensagem: 'A operação foi recusada. Nenhuma alteração foi confirmada.',
          });
        } else {
          this.consultarEstado(true, {
            mensagem: 'Operação não confirmada. Confira o estado atualizado antes de agir.',
          });
        }
      },
    });
  }

  private tratarAcessoRecusado(erro: unknown): boolean {
    if (!(erro instanceof HttpErrorResponse)) return false;
    if (this.porSessao && erro.status === 401) {
      this.mudouAcesso.next();
      this.limparDados();
      this.estado.set('sem-sessao');
      this.focar(this.entrada);
    } else if (erro.status === 404) {
      this.marcarIndisponivel();
    } else {
      return false;
    }
    return true;
  }

  private limparDados(): void {
    this.retornoPendente = undefined;
    this.limparRetorno();
    this.distribuicao.set(null);
    this.rascunho.set([]);
    this.acessos.set(null);
    this.prazo.set('');
    this.emailConsulta.set('');
    this.modalidade.set('ANONIMA');
    this.confirmarEncerramento.set(false);
    this.erroAdmin.set(null);
    this.gravacao.set(null);
  }

  private marcarIndisponivel(): void {
    this.mudouAcesso.next();
    this.limparDados();
    this.estado.set('indisponivel');
  }

  private podeEditar(): boolean {
    return this.estado() === 'pronta' && this.emPreparacao() && !this.gravacao();
  }

  private novoItem(email: string): EmailEmEdicao {
    return { id: this.proximoId++, email };
  }

  private limparRetorno(): void {
    this.aviso.set('');
    this.erro.set('');
    this.errosCampos.set(new Map());
  }

  private focarEditor(indice: number): void {
    afterNextRender(
      () => {
        const campo = this.camposEmail()[indice]?.nativeElement;
        (campo ?? this.botaoAdicionar()?.nativeElement)?.focus();
      },
      { injector: this.injector },
    );
  }

  private focar(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }

  private noAcessoAtual<T>(origem: Observable<T>): Observable<T> {
    return origem.pipe(takeUntil(this.mudouAcesso), takeUntilDestroyed(this.destroyRef));
  }
}
