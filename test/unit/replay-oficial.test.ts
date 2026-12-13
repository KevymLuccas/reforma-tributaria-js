// Replay byte a byte dos pares requisição/resposta oficiais: o servidor mock
// devolve exatamente os bytes das saídas oficiais e confere que o SDK enviou
// exatamente os bytes das entradas oficiais.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CalculadoraRTC } from '../../src/index.js';
import {
  CENARIOS_COMPRAS_GOVERNAMENTAIS,
  TIPOS_XML_GERACAO,
  blocosJsonDocs,
  iguaisBytes,
  lerBytes,
  lerTexto,
  xmlsValidos,
} from '../auxiliares/oficiais.js';
import { iniciarServidorMock, type RespostaMock, type ServidorMock } from '../auxiliares/servidor-mock.js';

let mock: ServidorMock;
let rtc: CalculadoraRTC;
let proxima: RespostaMock;

beforeAll(async () => {
  mock = await iniciarServidorMock(() => proxima);
  rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: false });
});
afterAll(() => mock.fechar());

function servir(corpo: Uint8Array | string, contentType = 'application/json', headers: Record<string, string> = {}) {
  proxima = { status: 200, corpo, headers: { 'content-type': contentType, ...headers } };
}
const ultima = () => mock.requisicoes.at(-1)!;
const utf8 = (b: Uint8Array) => new TextDecoder().decode(b);

describe('compras governamentais (CompraGovControllerArquivoTest oficial)', () => {
  for (const c of CENARIOS_COMPRAS_GOVERNAMENTAIS) {
    it(`${c.nome}: regime geral`, async () => {
      const entrada = lerBytes(c.entrada);
      const saida = lerBytes(c.saidaRegimeGeral);
      servir(saida, 'application/json', { 'x-warning-dados-simulados': '6', 'x-calc-app-version': '1.7.3-a286b4b3' });

      const r = await rtc.requisitar('calcularTributos', { corpo: entrada });

      expect(ultima().metodo).toBe('POST');
      expect(ultima().caminho).toBe('/api/calculadora/regime-geral');
      expect(ultima().headers['content-type']).toBe('application/json');
      expect(iguaisBytes(ultima().corpo, entrada)).toBe(true);
      expect(r.dados).toEqual(JSON.parse(utf8(saida)));
      expect(r.avisoDadosSimulados?.nome).toBe('CASO_CALCULOS_SIMULADOS');
      expect(r.versaoApp).toBe('1.7.3-a286b4b3');
    });

    it(`${c.nome}: observabilidade`, async () => {
      const entrada = lerBytes(c.entrada);
      const saida = lerBytes(c.saidaObservabilidade);
      servir(saida);

      const roc = await rtc.calcularRegimeGeralComObservabilidade(entrada);

      expect(ultima().caminho).toBe('/api/calculadora/observabilidade/regime-geral');
      expect(iguaisBytes(ultima().corpo, entrada)).toBe(true);
      expect(roc).toEqual(JSON.parse(utf8(saida)));
    });

    it(`${c.nome}: objeto JS é enviado como JSON equivalente`, async () => {
      const entrada = JSON.parse(lerTexto(c.entrada));
      servir(lerBytes(c.saidaRegimeGeral));
      await rtc.calcularRegimeGeral(entrada);
      expect(JSON.parse(ultima().corpo.toString('utf8'))).toEqual(entrada);
    });
  }
});

describe('regressão vários itens (TesteRegressaoVariosItens oficial)', () => {
  it('envia a entrada oficial e devolve o gabarito oficial', async () => {
    const entrada = lerBytes('entradas/calculoscorretos/varios_itens/Teste_Varios_Itens.json');
    const gabarito = lerBytes('saidas/Teste_Varios_Itens.json');
    servir(gabarito);
    const roc = await rtc.calcularRegimeGeral(entrada);
    expect(iguaisBytes(ultima().corpo, entrada)).toBe(true);
    expect(roc).toEqual(JSON.parse(utf8(gabarito)));
    expect(roc.objetos).toHaveLength(262);
  });
});

describe('docs/exemplos.md oficial', () => {
  const blocos = blocosJsonDocs();

  it('tem os 4 blocos JSON esperados', () => {
    expect(blocos).toHaveLength(4);
  });

  it('observabilidade: operacao.json -> resposta resumida', async () => {
    servir(blocos[1]!);
    const roc = await rtc.calcularRegimeGeralComObservabilidade(blocos[0]!);
    expect(ultima().corpo.toString('utf8')).toBe(blocos[0]);
    expect(roc.objetos?.map((o) => o.estadoItem)).toEqual([
      'CALCULO_SIMULADO',
      'CALCULO_SIMULADO',
      'CALCULO_SIMULADO',
      'INCONSISTENCIA_ENTRADA',
    ]);
    expect(roc.objetos?.[3]?.erros?.[0]?.code).toBe('REG-011');
  });

  it('base unificada: base.json -> resposta', async () => {
    servir(blocos[3]!);
    const r = await rtc.calcularBaseCalculoUnificada(blocos[2]!);
    expect(ultima().caminho).toBe('/api/calculadora/base-calculo/base-calculo-unificada');
    expect(ultima().corpo.toString('utf8')).toBe(blocos[2]);
    expect(r).toEqual({ baseRG: 870, baseIS: 840, baseSN: 1060, avisos: expect.any(Array) });
  });
});

describe('XML (XmlControllerTest oficial)', () => {
  for (const tipo of TIPOS_XML_GERACAO) {
    it(`gerar ${tipo}: XML devolvido sem alteração`, async () => {
      const entrada = lerBytes('entradas/xml/entrada.json');
      const xml = lerBytes(`entradas/xml/${tipo}.xml`);
      servir(xml, 'application/xml;charset=UTF-8');
      const r = await rtc.gerarXml(entrada, tipo);
      expect(ultima().url).toBe(`/api/calculadora/xml/generate?tipo=${tipo}`);
      expect(iguaisBytes(ultima().corpo, entrada)).toBe(true);
      expect(iguaisBytes(new TextEncoder().encode(r), xml)).toBe(true);
    });
  }

  for (const { arquivo, tipo, subtipo } of xmlsValidos()) {
    it(`validar ${arquivo}`, async () => {
      const xml = lerBytes(arquivo);
      servir('true');
      const ok = await rtc.validarXml(xml, { tipo: tipo as 'nfe', subtipo });
      expect(ok).toBe(true);
      expect(ultima().headers['content-type']).toBe('application/xml');
      expect(ultima().query.get('tipo')).toBe(tipo);
      expect(ultima().query.get('subtipo')).toBe(subtipo);
      expect(iguaisBytes(ultima().corpo, xml)).toBe(true);
    });
  }
});
