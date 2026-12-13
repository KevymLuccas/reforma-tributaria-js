import { afterEach, describe, expect, it } from 'vitest';
import {
  CalculadoraRTC,
  ErroHttpRTC,
  ErroRTC,
  ErroRedeRTC,
  ErroRespostaInvalidaRTC,
  ErroTempoEsgotadoRTC,
  VERSAO_PACOTE,
  interpretarAvisoDadosSimulados,
  type InfoResposta,
} from '../../src/index.js';
import { JSON_HEADERS, iniciarServidorMock, portaFechada, type ServidorMock } from '../auxiliares/servidor-mock.js';

let mock: ServidorMock | undefined;
afterEach(async () => {
  await mock?.fechar();
  mock = undefined;
});

const rapido = { atrasoInicialMs: 1, atrasoMaximoMs: 5 };

// Corpo de erro real devolvido pela calculadora oficial 1.7.3 (HTTP 422, application/problem+json).
const PROBLEMA_422 =
  '{"detail":"Dados do Imposto Seletivo devem ser informados para NCM 24021000 e data 2026-01-01","instance":"/api/calculadora/regime-geral","status":422,"title":"Dados do Imposto Seletivo não informados","type":"http://localhost/errors/dados-imposto-seletivo-nao-informados","timestamp":"2026-12-13T20:54:43.503547800Z"}';

describe('configuração', () => {
  it('usa http://localhost:8080/api por padrão e remove barras finais', () => {
    expect(new CalculadoraRTC().baseUrl).toBe('http://localhost:8080/api');
    expect(new CalculadoraRTC({ baseUrl: 'http://localhost:9999/api///' }).baseUrl).toBe('http://localhost:9999/api');
  });

  it('rejeita baseUrl sem http(s)', () => {
    expect(() => new CalculadoraRTC({ baseUrl: 'localhost:8080' })).toThrow(ErroRTC);
  });

  it('exige corpo nas operações POST e parâmetros de caminho', async () => {
    const rtc = new CalculadoraRTC({ baseUrl: 'http://localhost:1/api' });
    await expect(rtc.requisitar('calcularTributos', {})).rejects.toThrow(/corpo da requisição é obrigatório/);
    await expect(rtc.requisitar('listarPorCstCbsIbs', { query: { data: '2026-01-01' } })).rejects.toThrow(
      /Parâmetro de caminho obrigatório: cst/,
    );
  });
});

describe('requisição', () => {
  it('codifica caminho e query, omite undefined e envia User-Agent e headers extras', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{}' }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, headers: { 'x-extra': 'a' } });
    await rtc.consultarNomenclatura('NF e/ç', '000001', { data: '2026-01-01' }, { headers: { 'x-por-chamada': 'b' } });
    await rtc.listarLocaisFornecimentoNfse({ dataFatoGerador: undefined } as never);
    const [r1, r2] = mock.requisicoes;
    expect(r1!.url).toBe('/api/calculadora/dados-abertos/nomenclatura/NF%20e%2F%C3%A7/000001?data=2026-01-01');
    expect(r1!.headers['user-agent']).toBe(`reforma-tributaria-js/${VERSAO_PACOTE}`);
    expect(r1!.headers['x-extra']).toBe('a');
    expect(r1!.headers['x-por-chamada']).toBe('b');
    expect(r1!.metodo).toBe('GET');
    expect(r1!.corpo.length).toBe(0);
    expect(r2!.url).toBe('/api/calculadora/nfse/locais-fornecimento');
  });

  it('envia string, Uint8Array e ArrayBuffer sem alterar os bytes', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{}' }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x20, 0x7d, 0x0d, 0x0a]); // BOM + "{ }\r\n"
    await rtc.calcularRegimeGeral('{ "a" : 1 }\n');
    await rtc.calcularRegimeGeral(bytes);
    await rtc.calcularRegimeGeral(bytes.slice().buffer);
    expect(mock.requisicoes[0]!.corpo.toString('utf8')).toBe('{ "a" : 1 }\n');
    expect([...mock.requisicoes[1]!.corpo]).toEqual([...bytes]);
    expect([...mock.requisicoes[2]!.corpo]).toEqual([...bytes]);
  });

  it('não sobrescreve um content-type informado', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{}' }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    await rtc.calcularRegimeGeral('{}', { headers: { 'Content-Type': 'application/json;charset=UTF-8' } });
    expect(mock.requisicoes[0]!.headers['content-type']).toBe('application/json;charset=UTF-8');
  });
});

describe('resposta', () => {
  it('expõe versões, aviso de dados simulados e chama aoReceberResposta', async () => {
    mock = await iniciarServidorMock(() => ({
      status: 200,
      headers: {
        ...JSON_HEADERS,
        'X-CALC-APP-VERSION': '1.7.3-a286b4b3',
        'X-CALC-DB-VERSION': 'V0074',
        'x-warning-dados-simulados': '6',
      },
      corpo: '{"objetos":[]}',
    }));
    const vistas: InfoResposta[] = [];
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, aoReceberResposta: (i) => vistas.push(i) });
    const r = await rtc.requisitar('calcularTributos', { corpo: {} });
    expect(r.status).toBe(200);
    expect(r.versaoApp).toBe('1.7.3-a286b4b3');
    expect(r.versaoDb).toBe('V0074');
    expect(r.avisoDadosSimulados).toEqual({
      codigo: 6,
      nome: 'CASO_CALCULOS_SIMULADOS',
      descricao: expect.stringContaining('informadas pelo usuário'),
    });
    expect(vistas).toHaveLength(1);
    expect(vistas[0]).toMatchObject({ operacao: 'calcularTributos', metodo: 'POST', status: 200, tentativa: 1 });
  });

  it('devolve texto para XML e undefined para corpo vazio', async () => {
    mock = await iniciarServidorMock((req) =>
      req.caminho.endsWith('generate')
        ? { status: 200, headers: { 'content-type': 'application/xml;charset=UTF-8' }, corpo: '<a>ç</a>' }
        : { status: 200 },
    );
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    expect(await rtc.gerarXml('{}', 'nfe')).toBe('<a>ç</a>');
    expect(await rtc.versao()).toBeUndefined();
  });

  it('interpreta "*/*" com corpo JSON (ex.: /versao/status)', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, corpo: '{"versaoAtual":"x"}' }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    expect(await rtc.statusVersaoOffline()).toEqual({ versaoAtual: 'x' });
  });

  it('lança ErroRespostaInvalidaRTC para JSON inválido', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{oops' }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    await expect(rtc.versao()).rejects.toBeInstanceOf(ErroRespostaInvalidaRTC);
  });

  it('avisos desconhecidos não quebram', () => {
    expect(interpretarAvisoDadosSimulados('99')).toMatchObject({ codigo: 99, nome: 'DESCONHECIDO' });
    expect(interpretarAvisoDadosSimulados(null)).toBeUndefined();
    expect(interpretarAvisoDadosSimulados(' ')).toBeUndefined();
  });
});

describe('erros HTTP', () => {
  it('422 problem+json vira ErroHttpRTC com o problema interpretado (sem novas tentativas)', async () => {
    mock = await iniciarServidorMock(() => ({
      status: 422,
      headers: { 'content-type': 'application/problem+json' },
      corpo: PROBLEMA_422,
    }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: rapido });
    const erro = await rtc.calcularRegimeGeral('{}').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroHttpRTC);
    const e = erro as ErroHttpRTC;
    expect(e.status).toBe(422);
    expect(e.problema?.title).toBe('Dados do Imposto Seletivo não informados');
    expect(e.problema?.timestamp).toBe('2026-12-13T20:54:43.503547800Z');
    expect(e.corpo).toBe(PROBLEMA_422);
    expect(e.message).toContain('HTTP 422: Dados do Imposto Seletivo devem ser informados');
    expect(e.message).toContain('/calculadora/regime-geral');
    expect(mock.requisicoes).toHaveLength(1);
  });

  it('404 sem corpo (como /observabilidade/erros com código inexistente)', async () => {
    mock = await iniciarServidorMock(() => ({ status: 404 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl });
    const e = (await rtc.consultarErro('XYZ').catch((x: unknown) => x)) as ErroHttpRTC;
    expect(e).toBeInstanceOf(ErroHttpRTC);
    expect(e.status).toBe(404);
    expect(e.problema).toBeUndefined();
    expect(e.message).toMatch(/GET .*erros\?codigo=XYZ -> HTTP 404$/);
  });
});

describe('novas tentativas', () => {
  it('repete 503 e devolve a resposta quando a calculadora se recupera', async () => {
    mock = await iniciarServidorMock((_, i) =>
      i < 2 ? { status: 503 } : { status: 200, headers: JSON_HEADERS, corpo: '{"versaoApp":"1"}' },
    );
    const tentativas: number[] = [];
    const rtc = new CalculadoraRTC({
      baseUrl: mock.baseUrl,
      repetir: rapido,
      aoReceberResposta: (i) => tentativas.push(i.tentativa),
    });
    expect(await rtc.versao()).toEqual({ versaoApp: '1' });
    expect(tentativas).toEqual([1, 2, 3]);
  });

  it('desiste após o número de tentativas configurado', async () => {
    mock = await iniciarServidorMock(() => ({ status: 502 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: { ...rapido, tentativas: 3 } });
    await expect(rtc.versao()).rejects.toMatchObject({ status: 502 });
    expect(mock.requisicoes).toHaveLength(4);
  });

  it('respeita Retry-After (limitado por atrasoMaximoMs)', async () => {
    mock = await iniciarServidorMock((_, i) =>
      i === 0 ? { status: 503, headers: { 'retry-after': '0' } } : { status: 200, headers: JSON_HEADERS, corpo: '{}' },
    );
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: { atrasoInicialMs: 60_000, atrasoMaximoMs: 60_000 } });
    const inicio = Date.now();
    await rtc.versao();
    expect(Date.now() - inicio).toBeLessThan(5_000);
  });

  it('repetir: false desativa novas tentativas', async () => {
    mock = await iniciarServidorMock(() => ({ status: 503 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: false });
    await expect(rtc.versao()).rejects.toBeInstanceOf(ErroHttpRTC);
    expect(mock.requisicoes).toHaveLength(1);
  });

  it('não repete erros 4xx/500', async () => {
    mock = await iniciarServidorMock(() => ({ status: 500 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: rapido });
    await expect(rtc.versao()).rejects.toMatchObject({ status: 500 });
    expect(mock.requisicoes).toHaveLength(1);
  });
});

describe('rede e tempo esgotado', () => {
  it('conexão recusada vira ErroRedeRTC com dica, após as novas tentativas', async () => {
    const porta = await portaFechada();
    let respostas = 0;
    const rtc = new CalculadoraRTC({
      baseUrl: `http://localhost:${porta}/api`,
      repetir: rapido,
      aoReceberResposta: () => respostas++,
    });
    const e = await rtc.versao().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErroRedeRTC);
    expect((e as Error).message).toMatch(/ECONNREFUSED/);
    expect((e as Error).message).toMatch(/A calculadora está rodando nessa URL\?/);
    expect(respostas).toBe(0);
  });

  it('conexão derrubada é repetida (emFalhaDeRede)', async () => {
    mock = await iniciarServidorMock((_, i) =>
      i === 0 ? { derrubar: true } : { status: 200, headers: JSON_HEADERS, corpo: '{"ok":true}' },
    );
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: rapido });
    expect(await rtc.versao()).toEqual({ ok: true });
    expect(mock.requisicoes).toHaveLength(2);
  });

  it('tempo esgotado vira ErroTempoEsgotadoRTC e, por padrão, não é repetido', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{}', atrasoMs: 500 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, timeoutMs: 50, repetir: rapido });
    const e = await rtc.versao().catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErroTempoEsgotadoRTC);
    expect((e as ErroTempoEsgotadoRTC).timeoutMs).toBe(50);
    expect(mock.requisicoes).toHaveLength(1);
  });

  it('emTempoEsgotado: true repete; timeoutMs por chamada tem precedência', async () => {
    mock = await iniciarServidorMock((_, i) => ({
      status: 200,
      headers: JSON_HEADERS,
      corpo: '{}',
      atrasoMs: i === 0 ? 500 : 0,
    }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, timeoutMs: 10_000, repetir: { ...rapido, emTempoEsgotado: true } });
    expect(await rtc.versao({ timeoutMs: 50 })).toEqual({});
    expect(mock.requisicoes).toHaveLength(2);
  });

  it('cancelamento pelo AbortSignal do usuário vira ErroRTC e não é repetido', async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: JSON_HEADERS, corpo: '{}', atrasoMs: 500 }));
    const rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: { ...rapido, emTempoEsgotado: true } });
    const controle = new AbortController();
    setTimeout(() => controle.abort(), 30);
    const e = await rtc.versao({ signal: controle.signal }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErroRTC);
    expect(e).not.toBeInstanceOf(ErroTempoEsgotadoRTC);
    expect((e as Error).message).toMatch(/cancelada/);
    expect(mock.requisicoes).toHaveLength(1);
  });

  it('aceita fetch injetado', async () => {
    const chamadas: string[] = [];
    const rtc = new CalculadoraRTC({
      baseUrl: 'http://localhost:8080/api',
      fetch: async (url) => {
        chamadas.push(String(url));
        return new Response('{"versaoApp":"teste"}', { headers: JSON_HEADERS });
      },
    });
    expect(await rtc.versao()).toEqual({ versaoApp: 'teste' });
    expect(chamadas).toEqual(['http://localhost:8080/api/calculadora/dados-abertos/versao']);
  });
});
