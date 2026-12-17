export const rotulosParticipacao = {
  EM_PREPARACAO: 'Em preparação',
  ABERTA: 'Aberta',
  ENCERRADA: 'Encerrada',
};

export type EstadoParticipacao = keyof typeof rotulosParticipacao;
