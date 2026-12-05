import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

const API_BASE_URL_META = 'meta[name="forms-api-base-url"]';

@Injectable({ providedIn: 'root' })
export class ConfigService {
  private readonly document = inject(DOCUMENT);

  apiUrl(path: string): string {
    const baseUrl = this.document.querySelector<HTMLMetaElement>(API_BASE_URL_META)?.content.trim().replace(/\/+$/, '') ?? '';
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return baseUrl ? `${baseUrl}${normalizedPath}` : `/api${normalizedPath}`;
  }
}
