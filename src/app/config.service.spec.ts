import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { ConfigService } from './config.service';

describe('ConfigService', () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    meta = document.createElement('meta');
    meta.name = 'forms-api-base-url';
    document.head.append(meta);
    TestBed.configureTestingModule({ providers: [{ provide: DOCUMENT, useValue: document }] });
  });

  afterEach(() => meta.remove());

  it('uses same-origin API paths when no base URL is configured', () => {
    expect(TestBed.inject(ConfigService).apiUrl('/coletas/1/formularios')).toBe('/api/coletas/1/formularios');
  });

  it('combines an environment-provided base URL and an API path', () => {
    meta.content = 'https://api.example.test/';
    expect(TestBed.inject(ConfigService).apiUrl('/coletas/1/formularios')).toBe('https://api.example.test/coletas/1/formularios');
  });
});
