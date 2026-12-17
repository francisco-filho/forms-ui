export interface Opcao {
  id: string;
  rotulo: string;
  classificacao: 'COMUM' | 'NAO_SEI' | 'NAO_SE_APLICA';
}

export interface Campo {
  id: string;
  rotulo: string;
  tipo: 'TEXTO_CURTO' | 'TEXTO_AMPLO' | 'SELECAO_UNICA' | 'SELECAO_MULTIPLA';
  obrigatorio: boolean;
  ordem: number;
  apresentacao?: 'BOTOES_RADIO' | 'COMBOBOX' | 'CAIXAS_SELECAO';
  disponibilizacao?: 'IMEDIATA' | 'SOB_DEMANDA';
  opcoes?: Opcao[];
  minimoSelecoes?: number;
  maximoSelecoes?: number;
}

export const rotulosTiposCampo: Record<Campo['tipo'], string> = {
  TEXTO_CURTO: 'Texto curto',
  TEXTO_AMPLO: 'Texto longo',
  SELECAO_UNICA: 'Seleção única',
  SELECAO_MULTIPLA: 'Seleção múltipla',
};
