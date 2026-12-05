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
import {
  AcessoDistribuicao,
  Destinatario,
  Distribuicao,
  DistribuicaoService,
} from './distribuicao.service';
import { lerPendencias, validarParaEnvio } from './pendencias-distribuicao';

interface EmailEmEdicao {
  id: number;
  email: string;
}

type EstadoPagina = 'carregando' | 'indisponivel' | 'erro' | 'pronta' | 'reconciliando' | 'incerta';
type Gravacao = 'salvando' | 'enviando';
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
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly mudouAcesso = new Subject<void>();
  private readonly camposEmail = viewChildren<ElementRef<HTMLInputElement>>('campoEmail');
  private readonly botaoAdicionar = viewChild<ElementRef<HTMLButtonElement>>('botaoAdicionar');
  private acesso: AcessoDistribuicao | null = null;
  private proximoId = 0;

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

  ngOnInit(): void {
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        startWith(null),
        map(() => ({
          coletaId: this.rota.snapshot.paramMap.get('coletaId') ?? '',
          credencial: this.rota.snapshot.fragment ?? '',
        })),
        distinctUntilChanged((a, b) => a.coletaId === b.coletaId && a.credencial === b.credencial),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((acesso) => {
        this.mudouAcesso.next();
        this.acesso = uuid.test(acesso.coletaId) && acesso.credencial.trim() ? acesso : null;
        this.distribuicao.set(null);
        this.rascunho.set([]);
        this.consultarEstado(false);
      });
  }

  protected consultarNovamente(): void {
    const estado = this.estado();
    if (estado === 'erro' || estado === 'incerta') this.consultarEstado(estado === 'incerta');
  }

  protected atualizarSituacao(): void {
    if (this.estado() === 'pronta' && this.distribuicao()?.situacao === 'EM_ENVIO') {
      this.consultarEstado(true);
    }
  }

  private consultarEstado(reconciliar: boolean): void {
    this.limparRetorno();
    this.gravacao.set(null);
    if (!this.acesso) {
      this.marcarIndisponivel();
      return;
    }
    const preservarEdicao = reconciliar && this.emPreparacao() && this.alterada();
    this.estado.set(reconciliar ? 'reconciliando' : 'carregando');
    this.noAcessoAtual(this.api.consultar(this.acesso)).subscribe({
      next: (distribuicao) => this.aplicarDistribuicao(distribuicao, preservarEdicao, reconciliar),
      error: (erro: unknown) => {
        if (erro instanceof HttpErrorResponse && [400, 404].includes(erro.status)) {
          this.marcarIndisponivel();
        } else {
          this.estado.set(reconciliar ? 'incerta' : 'erro');
        }
      },
    });
  }

  private aplicarDistribuicao(
    distribuicao: Distribuicao,
    preservarEdicao: boolean,
    anunciarPreparo: boolean,
  ): void {
    this.distribuicao.set(distribuicao);
    if (distribuicao.situacao === 'EM_PREPARACAO') {
      if (!preservarEdicao) {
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
    if (!acesso || !distribuicao || !this.podeEditar() || this.alterada()) return;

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
        this.aplicarDistribuicao(resultado, false, false);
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
    if (erro instanceof HttpErrorResponse && erro.status === 404) {
      this.marcarIndisponivel();
    } else if (erro instanceof HttpErrorResponse && erro.status === 400) {
      const pendencias = lerPendencias(erro.error, total);
      this.errosCampos.set(pendencias.campos);
      this.erro.set(pendencias.geral || mensagemPadrao);
    } else {
      // Um conflito ou erro sem confirmação pode ter deixado a lista ou a tentativa em outro estado.
      this.consultarEstado(true);
    }
  }

  private marcarIndisponivel(): void {
    this.distribuicao.set(null);
    this.rascunho.set([]);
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

  private noAcessoAtual<T>(origem: Observable<T>): Observable<T> {
    return origem.pipe(takeUntil(this.mudouAcesso), takeUntilDestroyed(this.destroyRef));
  }
}
