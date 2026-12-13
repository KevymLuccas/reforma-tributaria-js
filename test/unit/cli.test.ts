import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { executarCli, type IoCli } from '../../src/cli/principal.js';
import { VERSAO_PACOTE } from '../../src/versao.js';
import { CENARIOS_COMPRAS_GOVERNAMENTAIS, RAIZ_OFICIAIS, RAIZ_PROJETO, iguaisBytes, lerBytes } from '../auxiliares/oficiais.js';
import { iniciarServidorMock, portaFechada, type RespostaMock, type ServidorMock } from '../auxiliares/servidor-mock.js';

let mock: ServidorMock;
let proxima: RespostaMock;
beforeAll(async () => {
  mock = await iniciarServidorMock(() => proxima);
});
afterAll(() => mock.fechar());

async function rodar(args: string[], extra: Partial<IoCli> = {}) {
  let saida = '';
  let erro = '';
  const codigo = await executarCli(args, {
    escreverSaida: (t) => (saida += t),
    escreverErro: (t) => (erro += t),
    env: { RTC_BASE_URL: mock.baseUrl },
    ...extra,
  });
  return { codigo, saida, erro };
}

const cenario = CENARIOS_COMPRAS_GOVERNAMENTAIS[0]!;

describe('CLI', () => {
  it('--version e ajuda', async () => {
    expect(await rodar(['--version'])).toMatchObject({ codigo: 0, saida: `${VERSAO_PACOTE}\n` });
    const ajuda = await rodar(['ajuda']);
    expect(ajuda.codigo).toBe(0);
    expect(ajuda.saida).toContain('reforma-tributaria calcular <arquivo.json|->');
    expect((await rodar([])).codigo).toBe(2);
  });

  it('calcular arquivo.json: envia os bytes do arquivo e imprime o ROC', async () => {
    proxima = {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'x-calc-app-version': '1.7.3-a286b4b3',
        'x-calc-db-version': 'V0074',
        'x-warning-dados-simulados': '6',
      },
      corpo: lerBytes(cenario.saidaRegimeGeral),
    };
    const r = await rodar(['calcular', join(RAIZ_OFICIAIS, cenario.entrada)]);
    expect(r.codigo).toBe(0);
    expect(iguaisBytes(mock.requisicoes.at(-1)!.corpo, lerBytes(cenario.entrada))).toBe(true);
    expect(mock.requisicoes.at(-1)!.caminho).toBe('/api/calculadora/regime-geral');
    expect(JSON.parse(r.saida)).toEqual(JSON.parse(readFileSync(join(RAIZ_OFICIAIS, cenario.saidaRegimeGeral), 'utf8')));
    expect(r.erro).toContain('app 1.7.3-a286b4b3 / base V0074');
    expect(r.erro).toContain('CASO_CALCULOS_SIMULADOS');
  });

  it('calcular --observabilidade lendo da entrada padrão, --url e --compacto', async () => {
    proxima = { status: 200, headers: { 'content-type': 'application/json' }, corpo: '{ "objetos" : [ ] }' };
    const r = await rodar(['calcular', '-', '--observabilidade', '--compacto', `--url=${mock.baseUrl}`], {
      env: {},
      lerEntradaPadrao: async () => new TextEncoder().encode('{"x":1}'),
    });
    expect(r).toMatchObject({ codigo: 0, saida: '{"objetos":[]}\n' });
    expect(mock.requisicoes.at(-1)!.caminho).toBe('/api/calculadora/observabilidade/regime-geral');
    expect(mock.requisicoes.at(-1)!.corpo.toString()).toBe('{"x":1}');
  });

  it('versao, erro, gerar-xml, validar-xml, base-unificada e pedagio', async () => {
    proxima = { status: 200, headers: { 'content-type': 'application/json' }, corpo: '{"versaoApp":"1"}' };
    expect((await rodar(['versao'])).codigo).toBe(0);
    expect(mock.requisicoes.at(-1)!.caminho).toBe('/api/calculadora/dados-abertos/versao');

    await rodar(['erro', 'REG-011']);
    expect(mock.requisicoes.at(-1)!.url).toBe('/api/calculadora/observabilidade/erros?codigo=REG-011');

    proxima = { status: 200, headers: { 'content-type': 'application/xml' }, corpo: lerBytes('entradas/xml/nfe.xml') };
    const xml = await rodar(['gerar-xml', join(RAIZ_OFICIAIS, 'entradas/xml/entrada.json'), '--tipo', 'nfe']);
    expect(xml.codigo).toBe(0);
    // O XML é impresso como veio, garantindo apenas a quebra de linha final.
    const esperado = readFileSync(join(RAIZ_OFICIAIS, 'entradas/xml/nfe.xml'), 'utf8');
    expect(xml.saida).toBe(esperado.endsWith('\n') ? esperado : `${esperado}\n`);
    expect(mock.requisicoes.at(-1)!.url).toBe('/api/calculadora/xml/generate?tipo=nfe');

    proxima = { status: 200, headers: { 'content-type': 'application/json' }, corpo: 'true' };
    const v = await rodar([
      'validar-xml',
      join(RAIZ_OFICIAIS, 'xml/nfe/valido/grupo/nfe_valido.xml'),
      '--tipo',
      'nfe',
      '--subtipo',
      'grupo',
    ]);
    expect(v).toMatchObject({ codigo: 0, saida: 'true\n' });
    expect(mock.requisicoes.at(-1)!.headers['content-type']).toBe('application/xml');

    proxima = { status: 200, headers: { 'content-type': 'application/json' }, corpo: '{}' };
    await rodar(['base-unificada', join(RAIZ_OFICIAIS, 'docs/exemplos.md')]);
    expect(mock.requisicoes.at(-1)!.caminho).toBe('/api/calculadora/base-calculo/base-calculo-unificada');
    await rodar(['pedagio', join(RAIZ_OFICIAIS, 'entradas/pedagio/entrada.json')]);
    expect(mock.requisicoes.at(-1)!.caminho).toBe('/api/calculadora/pedagio');
  });

  it('erro HTTP da calculadora: código 1 e corpo do problema na saída de erro', async () => {
    proxima = {
      status: 422,
      headers: { 'content-type': 'application/problem+json' },
      corpo: '{"status":422,"title":"Classificação tributária em desenvolvimento","detail":"x"}',
    };
    const r = await rodar(['calcular', join(RAIZ_OFICIAIS, cenario.entrada)]);
    expect(r.codigo).toBe(1);
    expect(r.saida).toBe('');
    expect(r.erro).toContain('HTTP 422');
    expect(r.erro).toContain('Classificação tributária em desenvolvimento');
  });

  it('calculadora fora do ar: código 1 com dica', async () => {
    const porta = await portaFechada();
    const r = await rodar(['versao', '--url', `http://localhost:${porta}/api`, '--timeout', '2000']);
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('A calculadora está rodando nessa URL?');
  });

  it('uso incorreto: código 2', async () => {
    expect((await rodar(['calcular'])).codigo).toBe(2);
    expect((await rodar(['calcular', 'nao-existe.json'])).erro).toContain('não foi possível ler');
    expect((await rodar(['gerar-xml', 'x.json', '--tipo', 'pdf'])).codigo).toBe(2);
    expect((await rodar(['validar-xml', 'x.xml', '--tipo', 'nfe'])).codigo).toBe(2);
    expect((await rodar(['erro'])).codigo).toBe(2);
    expect((await rodar(['xpto'])).codigo).toBe(2);
    expect((await rodar(['versao', '--timeout', 'abc'])).codigo).toBe(2);
    expect((await rodar(['versao', '--desconhecida'])).codigo).toBe(2);
    expect((await rodar(['versao', '--url', 'ftp://x'])).codigo).toBe(2);
  });
});

describe('versão', () => {
  it('VERSAO_PACOTE é igual à do package.json', () => {
    const pkg = JSON.parse(readFileSync(join(RAIZ_PROJETO, 'package.json'), 'utf8')) as { version: string };
    expect(VERSAO_PACOTE).toBe(pkg.version);
  });

  it('VERSAO_CALCULADORA_TESTADA bate com openapi/versao.json', async () => {
    const { VERSAO_CALCULADORA_TESTADA } = await import('../../src/versao.js');
    const v = JSON.parse(readFileSync(join(RAIZ_PROJETO, 'openapi', 'versao.json'), 'utf8')) as {
      versaoApp: string;
      versaoDb: string;
    };
    expect(VERSAO_CALCULADORA_TESTADA).toEqual({ versaoApp: v.versaoApp, versaoDb: v.versaoDb });
  });
});

describe('CLI compilado (dist), se existir', () => {
  const cli = join(RAIZ_PROJETO, 'dist', 'esm', 'cli.js');
  let existe = false;
  try {
    readFileSync(cli);
    existe = true;
  } catch {
    existe = false;
  }
  it.runIf(existe)('node dist/esm/cli.js --version', () => {
    expect(execFileSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }).trim()).toBe(VERSAO_PACOTE);
  });
});
