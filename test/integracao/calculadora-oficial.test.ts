// Testes de integração contra a calculadora oficial RODANDO (pacote offline oficial).
//   RTC_BASE_URL=http://localhost:8080/api npm run test:integracao
// Os resultados esperados vêm dos testes e exemplos oficiais do repositório
// ReceitaFederal/calculadora-rtc-regime-regular (copiados em exemplos/oficiais).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CalculadoraRTC, ErroHttpRTC, VERSAO_CALCULADORA_TESTADA } from '../../src/index.js';
import type { NomeOperacao, VersaoOutput } from '../../src/index.js';
import { validarCorrigido, resumirErros } from '../auxiliares/esquemas.js';
import {
  CENARIOS_COMPRAS_GOVERNAMENTAIS,
  ENTRADAS_COMPRAS_INVALIDAS,
  ENTRADAS_PROPOSITALMENTE_INVALIDAS,
  RAIZ_PROJETO,
  TIPOS_XML_GERACAO,
  blocosJsonDocs,
  entradasDeCalculo,
  lerBytes,
  lerJson,
  lerTexto,
  xmlsValidos,
} from '../auxiliares/oficiais.js';

const BASE_URL = process.env['RTC_BASE_URL'] ?? 'http://localhost:8080/api';
const rtc = new CalculadoraRTC({ baseUrl: BASE_URL, timeoutMs: 120_000, repetir: false });
const DIR_SAIDA = join(RAIZ_PROJETO, 'test', 'integracao', '.saida');

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Remove chaves (em qualquer profundidade), como os testes oficiais de regressão. */
function semChaves(v: Json, chaves: readonly string[]): Json {
  if (Array.isArray(v)) return v.map((x) => semChaves(x, chaves));
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !chaves.includes(k)).map(([k, x]) => [k, semChaves(x, chaves)]));
  }
  return v;
}

/** Diferenças estritas: mesmas chaves nos dois sentidos, mesmos tamanhos de lista, mesmos valores. */
function diferencasEstritas(esperado: Json, obtido: Json, caminho = '$', saida: string[] = []): string[] {
  if (Array.isArray(esperado) !== Array.isArray(obtido) || typeof esperado !== typeof obtido || (esperado === null) !== (obtido === null)) {
    saida.push(`${caminho}: tipo diferente`);
  } else if (Array.isArray(esperado) && Array.isArray(obtido)) {
    if (esperado.length !== obtido.length) saida.push(`${caminho}: ${esperado.length} itens vs ${obtido.length}`);
    esperado.forEach((e, i) => i < obtido.length && diferencasEstritas(e, obtido[i]!, `${caminho}[${i}]`, saida));
  } else if (esperado && typeof esperado === 'object' && obtido && typeof obtido === 'object') {
    const e = esperado as Record<string, Json>;
    const o = obtido as Record<string, Json>;
    for (const k of new Set([...Object.keys(e), ...Object.keys(o)])) {
      if (!(k in e)) saida.push(`${caminho}.${k}: inesperado`);
      else if (!(k in o)) saida.push(`${caminho}.${k}: ausente`);
      else diferencasEstritas(e[k]!, o[k]!, `${caminho}.${k}`, saida);
    }
  } else if (esperado !== obtido) {
    saida.push(`${caminho}: ${JSON.stringify(esperado)} vs ${JSON.stringify(obtido)}`);
  }
  return saida;
}

/**
 * Comparação "leniente" equivalente à de content().json(...) do Spring (JSONAssert LENIENT):
 * o esperado precisa estar contido no obtido; listas com o mesmo tamanho.
 */
function diferencasLenientes(esperado: Json, obtido: Json, caminho = '$', saida: string[] = []): string[] {
  if (Array.isArray(esperado)) {
    if (!Array.isArray(obtido) || obtido.length !== esperado.length) {
      saida.push(`${caminho}: lista diferente`);
      return saida;
    }
    esperado.forEach((e, i) => diferencasLenientes(e, obtido[i]!, `${caminho}[${i}]`, saida));
  } else if (esperado && typeof esperado === 'object') {
    if (!obtido || typeof obtido !== 'object' || Array.isArray(obtido)) {
      saida.push(`${caminho}: objeto esperado`);
      return saida;
    }
    for (const [k, v] of Object.entries(esperado)) {
      if (!(k in obtido)) saida.push(`${caminho}.${k}: ausente`);
      else diferencasLenientes(v, (obtido as Record<string, Json>)[k]!,`${caminho}.${k}`, saida);
    }
  } else if (esperado !== obtido) {
    saida.push(`${caminho}: ${JSON.stringify(esperado)} vs ${JSON.stringify(obtido)}`);
  }
  return saida;
}

async function statusDe(op: NomeOperacao, corpo: Uint8Array): Promise<number> {
  try {
    return (await rtc.requisitar(op, { corpo })).status;
  } catch (erro) {
    if (erro instanceof ErroHttpRTC) return erro.status;
    throw erro;
  }
}

const normalizarXml = (xml: string) => xml.replace(/>\s+</g, '><').trim();

let versao: VersaoOutput;

beforeAll(async () => {
  try {
    versao = await rtc.versao();
  } catch (erro) {
    throw new Error(
      `Calculadora oficial inacessível em ${BASE_URL}. Suba-a (ver README) ou defina RTC_BASE_URL.\n${String(erro)}`,
    );
  }
  mkdirSync(DIR_SAIDA, { recursive: true });
  writeFileSync(join(DIR_SAIDA, 'versao.json'), `${JSON.stringify({ baseUrl: BASE_URL, ...versao }, null, 2)}\n`);
  console.info(`calculadora oficial: app ${versao.versaoApp} / base ${versao.versaoDb} (${versao.ambiente ?? '?'})`);
});

describe('versão', () => {
  it('responde /dados-abertos/versao', () => {
    expect(versao.versaoApp).toMatch(/^\d+\.\d+\.\d+/);
    expect(versao.versaoDb).toMatch(/^V\d+/);
    if (versao.versaoApp !== VERSAO_CALCULADORA_TESTADA.versaoApp || versao.versaoDb !== VERSAO_CALCULADORA_TESTADA.versaoDb) {
      console.warn(
        `aviso: versão diferente da testada (${VERSAO_CALCULADORA_TESTADA.versaoApp} / ${VERSAO_CALCULADORA_TESTADA.versaoDb}); valores podem mudar.`,
      );
    }
  });
});

describe('compras governamentais (CalculadoraComprasGovernamentaisTest)', () => {
  for (const c of CENARIOS_COMPRAS_GOVERNAMENTAIS) {
    it(`${c.nome}: regime geral e observabilidade batem com as saídas oficiais`, async () => {
      const corpo = lerBytes(c.entrada);
      const rg = (await rtc.calcularRegimeGeral(corpo)) as unknown as Json;
      const obs = (await rtc.calcularRegimeGeralComObservabilidade(corpo)) as unknown as Json;
      expect(diferencasLenientes(lerJson<Json>(c.saidaRegimeGeral), rg)).toEqual([]);
      expect(diferencasLenientes(lerJson<Json>(c.saidaObservabilidade), obs)).toEqual([]);
    });
  }
  for (const arq of ENTRADAS_COMPRAS_INVALIDAS) {
    it(`${arq.split('/').at(-1)}: HTTP 4xx`, async () => {
      const status = await statusDe('calcularTributos', lerBytes(arq));
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(500);
    });
  }
});

describe('regressão com 262 itens (TesteRegressaoVariosItens)', () => {
  const corpo = lerBytes('entradas/calculoscorretos/varios_itens/Teste_Varios_Itens.json');
  const gabarito = lerJson<Json>('saidas/Teste_Varios_Itens.json');

  it('regime geral: idêntico ao gabarito, ignorando memoriaCalculo e calculoSimulado (como o teste oficial)', async () => {
    const obtido = (await rtc.calcularRegimeGeral(corpo)) as unknown as Json;
    const ex = ['memoriaCalculo', 'calculoSimulado'];
    expect(diferencasEstritas(semChaves(gabarito, ex), semChaves(obtido, ex))).toEqual([]);
  });

  it('observabilidade: idêntico ao gabarito, ignorando memoriaCalculo e estadoItem (como o teste oficial)', async () => {
    const obtido = (await rtc.calcularRegimeGeralComObservabilidade(corpo)) as unknown as Json;
    const ex = ['memoriaCalculo', 'estadoItem'];
    expect(diferencasEstritas(semChaves(gabarito, ex), semChaves(obtido, ex))).toEqual([]);
  });
});

describe('observabilidade (testes oficiais de observabilidade)', () => {
  it('entrada.json: HTTP 200 com o estado de cada item', async () => {
    const r = await rtc.calcularRegimeGeralComObservabilidade(lerBytes(ENTRADAS_PROPOSITALMENTE_INVALIDAS[0]!));
    expect(r.objetos?.map((o) => o.estadoItem)).toEqual([
      'INCONSISTENCIA_ENTRADA',
      'NAO_IMPLEMENTADO',
      'INCONSISTENCIA_ENTRADA',
      'INCONSISTENCIA_ENTRADA',
      'CALCULADO',
      'CALCULO_SIMULADO',
    ]);
  });
  for (const arq of ['observabilidade/entrada_com_erro_global.json', 'observabilidade/entrada_com_erro_422.json']) {
    it(`${arq}: HTTP 4xx`, async () => {
      const status = await statusDe('calcularTributosObservabilidade', lerBytes(`entradas/calculoscorretos/${arq}`));
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(500);
    });
  }
});

describe('docs/exemplos.md oficial', () => {
  const [operacao, , base] = blocosJsonDocs();

  it('cálculo com observabilidade: item 3, erro do item 4 e totais', async () => {
    const r = await rtc.requisitar('calcularTributosObservabilidade', { corpo: operacao! });
    expect(r.status).toBe(200);
    const objs = r.dados.objetos ?? [];
    expect(objs.map((o) => o.estadoItem)).toEqual(['CALCULO_SIMULADO', 'CALCULO_SIMULADO', 'CALCULO_SIMULADO', 'INCONSISTENCIA_ENTRADA']);
    expect(objs[2]?.tribCalc?.IBSCBS).toMatchObject({
      CST: '200',
      cClassTrib: '200028',
      gIBSCBS: {
        vBC: '1200.00',
        gIBSUF: { pIBSUF: '0.05', gRed: { pRedAliq: '60.00', pAliqEfet: '0.02' }, vIBSUF: '0.24' },
        gIBSMun: { pIBSMun: '0.05', gRed: { pRedAliq: '60.00', pAliqEfet: '0.02' }, vIBSMun: '0.24' },
        vIBS: '0.48',
        gCBS: { pCBS: '8.80', gRed: { pRedAliq: '60.00', pAliqEfet: '3.52' }, vCBS: '42.24' },
      },
    });
    // A documentação resume o erro; a API também devolve "type" (URL de /observabilidade/erros).
    expect(objs[3]?.erros).toMatchObject([
      {
        code: 'REG-011',
        title: 'NCM não vinculada',
        pointer: '#/itens/3/ncm',
        detail: 'NCM de código 02013000 não vinculada à Classificação Tributária de código 200035 (CBS e IBS)',
      },
    ]);
    expect(r.dados.total?.tribCalc).toMatchObject({
      ISTot: { vIS: '15.00' },
      IBSCBSTot: { vBCIBSCBS: '1465.00', gIBS: { vIBS: '0.64' }, gCBS: { vCBS: '56.76' } },
    });
    expect(r.avisoDadosSimulados).toBeDefined();
  });

  it('a mesma operação em /regime-geral: HTTP 422', async () => {
    expect(await statusDe('calcularTributos', new TextEncoder().encode(operacao!))).toBe(422);
  });

  it('base de cálculo unificada', async () => {
    const r = await rtc.calcularBaseCalculoUnificada(base!);
    expect(r).toMatchObject({ baseRG: 870, baseIS: 840, baseSN: 1060 });
    expect(new Set(r.avisos)).toEqual(
      new Set([
        'Campo vPIS não compõe as bases para o ano 2027 (vigência 2026–2026) e foi ignorado no cálculo',
        'Campo vCOFINS não compõe as bases para o ano 2027 (vigência 2026–2026) e foi ignorado no cálculo',
      ]),
    );
  });

  it('consulta NCM 22030000 (cerveja) com alíquota ad valorem do IS', async () => {
    expect(await rtc.consultarNcm({ ncm: '22030000', data: '2027-01-01' })).toMatchObject({
      tributadoPeloImpostoSeletivo: true,
      aliquotaAdValorem: 3,
    });
  });
});

describe('pedágio (CalculadoraPedagioTest)', () => {
  it('trechos e totais', async () => {
    const r = await rtc.calcularPedagio(lerBytes('entradas/pedagio/entrada.json'));
    expect(r.trechos?.map((t) => [t.cbs?.aliquotaEfetiva, t.cbs?.tributoCalculado])).toEqual([
      [0.09, 0.18],
      [0.18, 0.36],
      [0.27, 0.54],
      [0.36, 0.72],
    ]);
    expect(r.trechos?.map((t) => [t.ibsEstadual?.aliquotaEfetiva, t.ibsEstadual?.tributoCalculado])).toEqual([
      [0.01, 0.02],
      [0.02, 0.04],
      [0.03, 0.06],
      [0.04, 0.08],
    ]);
    expect(r.total).toMatchObject({
      cbsTotal: { baseCalculo: '200.00', valorTributo: '1.80' },
      ibsEstadualTotal: { valorTributo: '0.20' },
      ibsMunicipalTotal: { valorTributo: '0.00' },
    });
  });
});

describe('XML (testes oficiais de geração e validação)', () => {
  const roc = lerBytes('entradas/xml/entrada.json');
  for (const tipo of TIPOS_XML_GERACAO) {
    it(`gera ${tipo} igual ao XML oficial (espaços normalizados) e o valida`, async () => {
      const xml = await rtc.gerarXml(roc, tipo);
      expect(normalizarXml(xml)).toBe(normalizarXml(lerTexto(`entradas/xml/${tipo}.xml`)));
      expect(await rtc.validarXml(xml, { tipo, subtipo: 'grupo' })).toBe(true);
    });
  }
  for (const { arquivo, tipo, subtipo } of xmlsValidos()) {
    it(`${arquivo}: válido`, async () => {
      expect(await rtc.validarXml(lerBytes(arquivo), { tipo: tipo as 'nfe', subtipo })).toBe(true);
    });
  }
  it('XML inválido: HTTP 422', async () => {
    await expect(rtc.validarXml('<x/>', { tipo: 'nfe', subtipo: 'grupo' })).rejects.toMatchObject({ status: 422 });
  });
});

describe('erros e dados abertos', () => {
  it('erro REG-011', async () => {
    expect(await rtc.consultarErro('REG-011')).toEqual({
      codigo: 'REG-011',
      titulo: 'NCM não vinculada',
      descricao: 'O código NCM informado não está vinculado a nenhuma classificação tributária vigente.',
    });
  });
  it('erro inexistente: HTTP 404', async () => {
    await expect(rtc.consultarErro('XYZ')).rejects.toMatchObject({ status: 404 });
  });
  it('alíquotas de referência de 2026 (LC 214/2025, arts. 343 e 346)', async () => {
    expect(await rtc.consultarAliquotaUniao({ data: '2026-06-01' })).toMatchObject({ aliquotaReferencia: 0.9 });
    expect(await rtc.consultarAliquotaUf({ codigoUf: 53, data: '2026-06-01' })).toMatchObject({ aliquotaReferencia: 0.1 });
    expect(await rtc.consultarAliquotaMunicipio({ codigoMunicipio: 5300108, data: '2026-06-01' })).toMatchObject({
      aliquotaReferencia: 0,
    });
  });
});

describe('todas as entradas de cálculo oficiais', () => {
  // Status observados na versão testada. As entradas marcadas com 422/404 vêm de testes
  // oficiais que chamam o serviço direto (sem a validação do controller HTTP).
  const STATUS_REGIME_GERAL: Record<string, number> = {
    'Teste_000001_1.json': 422,
    'Teste_000001_3.json': 422,
    'Teste_200002_1.json': 422,
    'Teste_200002_3.json': 422,
    'Teste_200032_1.json': 422,
    'Teste_200032_3.json': 422,
    'Teste_510002_1.json': 404,
    'Teste_620001_1.json': 422,
    'totais/Teste_totais_1.json': 404,
    'observabilidade/entrada.json': 400,
  };
  const linhas: string[] = [];
  const entradas = entradasDeCalculo().filter(
    (f) =>
      !ENTRADAS_COMPRAS_INVALIDAS.includes(f) &&
      !f.endsWith('entrada_com_erro_global.json') &&
      !f.endsWith('entrada_com_erro_422.json'),
  );

  for (const arq of entradas) {
    const nome = arq.replace('entradas/calculoscorretos/', '');
    it(`${nome}: observabilidade 200 (resposta válida no schema) e regime geral ${STATUS_REGIME_GERAL[nome] ?? 200}`, async () => {
      const corpo = lerBytes(arq);
      const obs = await rtc.requisitar('calcularTributosObservabilidade', { corpo });
      expect(obs.status).toBe(200);
      expect(resumirErros(validarCorrigido('ObservabilidadeROCDomain', obs.dados))).toEqual([]);
      let statusRg: number;
      try {
        const rg = await rtc.requisitar('calcularTributos', { corpo });
        statusRg = rg.status;
        expect(resumirErros(validarCorrigido('ROCDomain', rg.dados))).toEqual([]);
      } catch (erro) {
        if (!(erro instanceof ErroHttpRTC)) throw erro;
        statusRg = erro.status;
      }
      expect(statusRg).toBe(STATUS_REGIME_GERAL[nome] ?? 200);
      const contagem = new Map<string, number>();
      for (const o of obs.dados.objetos ?? []) contagem.set(String(o.estadoItem), (contagem.get(String(o.estadoItem)) ?? 0) + 1);
      const estados = [...contagem].map(([e, n]) => `${e}x${n}`).join(',');
      const aviso = obs.avisoDadosSimulados ? `\taviso ${obs.avisoDadosSimulados.codigo}` : '';
      linhas.push(`${nome}\tRG ${statusRg}\tOBS ${estados}${aviso}`);
      writeFileSync(join(DIR_SAIDA, 'entradas.tsv'), `${[...linhas].sort().join('\n')}\n`);
    });
  }
});
