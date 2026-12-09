import { HttpResponse } from '@angular/common/http';

export function linkPrivadoConfirmado({ status, body }: HttpResponse<unknown>): string {
  if (status !== 201 || !body || typeof body !== 'object' || !('linkPrivado' in body)) return '';
  const { linkPrivado } = body;
  if (typeof linkPrivado !== 'string') return '';
  try {
    const url = new URL(linkPrivado);
    return url.protocol === 'https:' && url.hash.slice(1).trim() ? linkPrivado : '';
  } catch {
    return '';
  }
}
