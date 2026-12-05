export interface PendenciasDistribuicao {
  geral: string;
  campos: ReadonlyMap<number, string>;
}

export function lerPendencias(corpo: unknown, total: number): PendenciasDistribuicao {
  const campos = new Map<number, string>();
  let geral = '';
  if (
    corpo &&
    typeof corpo === 'object' &&
    'pendencias' in corpo &&
    Array.isArray(corpo.pendencias)
  ) {
    const caminhos: unknown[] = corpo.pendencias;
    for (const caminho of caminhos) {
      if (typeof caminho !== 'string') continue;
      const item = /^destinatarios\[(\d+)\]$/.exec(caminho);
      if (item && Number(item[1]) < total) {
        campos.set(Number(item[1]), 'Revise este endereço de e-mail.');
      } else if (caminho === 'destinatarios') {
        geral = 'Revise a lista de destinatários.';
      }
    }
  }
  return { geral, campos };
}
