import { FormControl, Validators } from '@angular/forms';

export interface PendenciasDistribuicao {
  geral: string;
  campos: ReadonlyMap<number, string>;
}

export function validarParaEnvio(emails: readonly string[]): PendenciasDistribuicao {
  if (!emails.length)
    return { geral: 'Adicione e salve pelo menos um destinatário.', campos: new Map() };

  const campos = new Map<number, string>();
  emails.forEach((email, indice) => {
    const dominio = email.slice(email.lastIndexOf('@') + 1);
    if (!email || !dominio.includes('.') || Validators.email(new FormControl(email))) {
      campos.set(indice, 'Informe um endereço de e-mail válido.');
    }
  });
  return { geral: campos.size ? 'Revise os e-mails indicados antes de enviar.' : '', campos };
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
      } else if (caminho === 'prazoParticipacao') {
        geral = 'O prazo de participação venceu. Não foi possível iniciar o envio.';
      } else if (caminho === 'destinatarios' && !geral) {
        geral = 'Revise a lista de destinatários.';
      }
    }
  }
  return { geral, campos };
}
