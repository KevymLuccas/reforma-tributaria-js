import { describe, expect, it } from 'vitest';
import { URL_ENDPOINT_OFICIAL, obterUrlDownload } from '../../scripts/baixar-calculadora-oficial.mjs';

function fetchFalso(status: number, corpo: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } })) as typeof fetch;
}

describe('scripts/baixar-calculadora-oficial.mjs', () => {
  it('usa o endpoint oficial de download', () => {
    expect(URL_ENDPOINT_OFICIAL).toBe(
      'https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/download/url?platform=jar',
    );
  });

  it('aceita downloadUrl HTTPS em domínio gov.br', async () => {
    const url = 'https://arquivos.exemplo.gov.br/calculadora-jar.zip';
    await expect(obterUrlDownload(URL_ENDPOINT_OFICIAL, fetchFalso(200, { downloadUrl: url }))).resolves.toBe(url);
  });

  it.each([
    'http://arquivos.exemplo.gov.br/calculadora-jar.zip',
    'https://exemplo.com/calculadora-jar.zip',
    'https://gov.br.exemplo.com/calculadora-jar.zip',
  ])('recusa %s', async (url) => {
    await expect(obterUrlDownload(URL_ENDPOINT_OFICIAL, fetchFalso(200, { downloadUrl: url }))).rejects.toThrow(/domínio oficial/);
  });

  it('erros do endpoint', async () => {
    await expect(obterUrlDownload(URL_ENDPOINT_OFICIAL, fetchFalso(503, {}))).rejects.toThrow('HTTP 503');
    await expect(obterUrlDownload(URL_ENDPOINT_OFICIAL, fetchFalso(200, {}))).rejects.toThrow('downloadUrl');
  });
});
