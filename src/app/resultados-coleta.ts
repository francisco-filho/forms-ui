import { Campo, Opcao } from './definicao-formulario';

interface RespostaRecebida {
  respostaId: string;
  emailDestinatario: string;
  formularioId: string;
  tituloFormulario?: string;
  versaoId: string;
  campos: CampoRespondido[];
}

interface CampoRespondido {
  campoId: string;
  rotulo: string;
  tipo: Campo['tipo'];
  valor?: string;
  opcoesSelecionadas?: Opcao[];
}

interface OpcaoConsolidada {
  opcaoId: string;
  rotulo: string;
  classificacao: Opcao['classificacao'];
  quantidade: number;
}

interface PerguntaSelecao {
  formularioId: string;
  tituloFormulario?: string;
  campoId: string;
  rotulo: string;
  tipo: Extract<Campo['tipo'], 'SELECAO_UNICA' | 'SELECAO_MULTIPLA'>;
}

type PerguntaConsolidada = PerguntaSelecao & { opcoes: OpcaoConsolidada[] };

type PerguntaAnonima = PerguntaSelecao &
  (
    | { disponibilidade: 'DISPONIVEL'; opcoes: OpcaoConsolidada[] }
    | { disponibilidade: 'INDISPONIVEL_POR_ANONIMATO' }
  );

export type ResultadosColeta =
  | { modalidade: 'IDENTIFICADA'; respostas: RespostaRecebida[]; perguntas: PerguntaConsolidada[] }
  | { modalidade: 'ANONIMA'; perguntas: PerguntaAnonima[] };
