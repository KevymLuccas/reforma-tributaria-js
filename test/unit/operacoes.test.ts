// Garante que o SDK cobre TODAS as operações do OpenAPI oficial, com o método e
// o caminho corretos, e que existe um método público para cada uma.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CalculadoraRTC, OPERACOES } from '../../src/index.js';
import { RAIZ_PROJETO } from '../auxiliares/oficiais.js';
import { iniciarServidorMock, type ServidorMock } from '../auxiliares/servidor-mock.js';

interface OperacaoSpec {
  operationId: string;
  requestBody?: { content: Record<string, unknown> };
}
const spec = JSON.parse(readFileSync(join(RAIZ_PROJETO, 'openapi', 'calculadora-rtc-regime-regular.json'), 'utf8')) as {
  paths: Record<string, Record<string, OperacaoSpec>>;
};

const doSpec = Object.entries(spec.paths).flatMap(([caminho, ops]) =>
  Object.entries(ops).map(([metodo, op]) => ({
    id: op.operationId,
    metodo: metodo.toUpperCase(),
    caminho,
    tipoCorpo: op.requestBody ? Object.keys(op.requestBody.content)[0] : undefined,
  })),
);

describe('tabela OPERACOES x OpenAPI oficial', () => {
  it('tem exatamente as mesmas operações (53)', () => {
    expect(Object.keys(OPERACOES).sort()).toEqual(doSpec.map((o) => o.id).sort());
    expect(doSpec).toHaveLength(53);
  });

  for (const o of doSpec) {
    it(`${o.id}: ${o.metodo} ${o.caminho}`, () => {
      const nossa = OPERACOES[o.id as keyof typeof OPERACOES] as { metodo: string; caminho: string; tipoCorpo?: string };
      expect(nossa.metodo).toBe(o.metodo);
      expect(nossa.caminho).toBe(o.caminho);
      expect(nossa.tipoCorpo).toBe(o.tipoCorpo);
    });
  }
});

type Chamada = (rtc: CalculadoraRTC) => Promise<unknown>;
const d = { data: '2026-01-01' } as never;

/** Uma chamada de exemplo para cada método público do cliente. */
const CHAMADAS: Record<string, Chamada> = {
  calcularRegimeGeral: (r) => r.calcularRegimeGeral('{}'),
  calcularRegimeGeralComObservabilidade: (r) => r.calcularRegimeGeralComObservabilidade('{}'),
  consultarErro: (r) => r.consultarErro('REG-011'),
  calcularPedagio: (r) => r.calcularPedagio('{}'),
  gerarXml: (r) => r.gerarXml('{}', 'nfe'),
  listarTiposXmlGeracao: (r) => r.listarTiposXmlGeracao(),
  validarXml: (r) => r.validarXml('<a/>', { tipo: 'nfe', subtipo: 'grupo' }),
  listarTiposXmlValidacao: (r) => r.listarTiposXmlValidacao(),
  calcularBaseCalculoUnificada: (r) => r.calcularBaseCalculoUnificada('{}'),
  calcularBaseCalculoUnificadaNfse: (r) => r.calcularBaseCalculoUnificadaNfse('{}'),
  calcularBaseCalculoCbsIbsMercadorias: (r) => r.calcularBaseCalculoCbsIbsMercadorias('{}'),
  calcularBaseCalculoIsMercadorias: (r) => r.calcularBaseCalculoIsMercadorias('{}'),
  calcularBaseCalculoNfse: (r) => r.calcularBaseCalculoNfse('{}'),
  validarIndicadorOperacaoNfse: (r) => r.validarIndicadorOperacaoNfse('{}'),
  consultarLocalOperacaoNfse: (r) => r.consultarLocalOperacaoNfse(d),
  listarIndicadoresOperacaoNfse: (r) => r.listarIndicadoresOperacaoNfse(d),
  listarLocaisFornecimentoNfse: (r) => r.listarLocaisFornecimentoNfse(),
  listarLocaisIncidenciaNfse: (r) => r.listarLocaisIncidenciaNfse(),
  listarSituacoesClassificacoesNfse: (r) => r.listarSituacoesClassificacoesNfse(d),
  versao: (r) => r.versao(),
  listarUfs: (r) => r.listarUfs(),
  listarMunicipios: (r) => r.listarMunicipios('DF'),
  listarSituacoesTributariasCbsIbs: (r) => r.listarSituacoesTributariasCbsIbs(d),
  listarSituacoesTributariasIs: (r) => r.listarSituacoesTributariasIs(d),
  listarSituacoesTributariasImpostoSeletivo: (r) => r.listarSituacoesTributariasImpostoSeletivo(d),
  listarClassificacoesTributariasPorIdSituacao: (r) => r.listarClassificacoesTributariasPorIdSituacao(1, d),
  listarClassificacoesTributariasCbsIbs: (r) => r.listarClassificacoesTributariasCbsIbs(d),
  listarClassificacoesTributariasCbsIbsPorCst: (r) => r.listarClassificacoesTributariasCbsIbsPorCst('000', d),
  consultarClassificacaoTributariaCbsIbs: (r) => r.consultarClassificacaoTributariaCbsIbs('000001', d),
  consultarValidadeClassificacaoTributariaPorDfe: (r) => r.consultarValidadeClassificacaoTributariaPorDfe('NFe', '000001', d),
  listarClassificacoesTributariasCbsIbsPorAtores: (r) => r.listarClassificacoesTributariasCbsIbsPorAtores(d),
  listarClassificacoesTributariasImpostoSeletivo: (r) => r.listarClassificacoesTributariasImpostoSeletivo(d),
  listarClassificacoesTributariasImpostoSeletivoPorCst: (r) => r.listarClassificacoesTributariasImpostoSeletivoPorCst('000', d),
  consultarClassificacaoTributariaIs: (r) => r.consultarClassificacaoTributariaIs('000001', d),
  listarClassificacoesTributariasPorNbs: (r) => r.listarClassificacoesTributariasPorNbs(d),
  validarNbsAplicavel: (r) => r.validarNbsAplicavel(d),
  validarNcmAplicavel: (r) => r.validarNcmAplicavel(d),
  consultarNcm: (r) => r.consultarNcm(d),
  listarNcmsVigentes: (r) => r.listarNcmsVigentes(d),
  consultarNbs: (r) => r.consultarNbs(d),
  listarNbs: (r) => r.listarNbs(d),
  listarNbsAplicaveis: (r) => r.listarNbsAplicaveis(d),
  listarFundamentacoesLegais: (r) => r.listarFundamentacoesLegais(d),
  consultarAliquotaUniao: (r) => r.consultarAliquotaUniao(d),
  consultarAliquotaUf: (r) => r.consultarAliquotaUf(d),
  consultarAliquotaMunicipio: (r) => r.consultarAliquotaMunicipio(d),
  listarGruposDfe: (r) => r.listarGruposDfe(),
  listarGruposAtores: (r) => r.listarGruposAtores(d),
  listarRedutoresCompraGovernamental: (r) => r.listarRedutoresCompraGovernamental(),
  listarTransferenciasCbs: (r) => r.listarTransferenciasCbs(),
  listarTransferenciasIbs: (r) => r.listarTransferenciasIbs(),
  consultarNomenclatura: (r) => r.consultarNomenclatura('NFe', '000001', d),
  statusVersaoOffline: (r) => r.statusVersaoOffline(),
};

const INTERNOS = new Set(['constructor', 'requisitar', 'montarUrl', 'executarUmaVez', 'dados']);

describe('um método público por operação', () => {
  let mock: ServidorMock;
  let rtc: CalculadoraRTC;
  const padroes = Object.entries(OPERACOES).map(([id, o]) => ({
    id,
    metodo: o.metodo as string,
    regex: new RegExp(`^/api${o.caminho.replace(/\{\w+\}/g, '[^/]+')}$`),
  }));

  beforeAll(async () => {
    mock = await iniciarServidorMock(() => ({ status: 200, headers: { 'content-type': 'application/json' }, corpo: '{}' }));
    rtc = new CalculadoraRTC({ baseUrl: mock.baseUrl, repetir: false });
  });
  afterAll(() => mock.fechar());

  it('a tabela de chamadas cobre todos os métodos públicos do cliente', () => {
    const metodos = Object.getOwnPropertyNames(CalculadoraRTC.prototype).filter((m) => !INTERNOS.has(m));
    expect(metodos.sort()).toEqual(Object.keys(CHAMADAS).sort());
  });

  it('cada método chama exatamente uma operação e todas as 53 são alcançadas', async () => {
    const cobertas = new Map<string, string>();
    for (const [nome, chamar] of Object.entries(CHAMADAS)) {
      const antes = mock.requisicoes.length;
      await chamar(rtc);
      expect(mock.requisicoes.length, nome).toBe(antes + 1);
      const req = mock.requisicoes.at(-1)!;
      const casadas = padroes.filter((p) => p.metodo === req.metodo && p.regex.test(req.caminho));
      // Caminhos fixos têm precedência sobre os com {parametro} (como no Spring).
      const op = casadas.find((p) => !OPERACOES[p.id as keyof typeof OPERACOES].caminho.includes('{')) ?? casadas[0];
      expect(op, `${nome}: ${req.metodo} ${req.caminho}`).toBeDefined();
      expect(cobertas.has(op!.id), `${op!.id} coberta duas vezes`).toBe(false);
      cobertas.set(op!.id, nome);
    }
    expect([...cobertas.keys()].sort()).toEqual(Object.keys(OPERACOES).sort());
  });
});
