// Valida TODOS os exemplos oficiais contra o OpenAPI oficial (intocado) e contra
// o OpenAPI com as correções documentadas (que é a fonte dos tipos do SDK).
import { describe, expect, it } from 'vitest';
import { PADRAO_DECIMAL } from '../../scripts/correcoes-openapi.mjs';
import { resumirErros, validarCorrigido, validarOficial, valorEm } from '../auxiliares/esquemas.js';
import {
  CENARIOS_COMPRAS_GOVERNAMENTAIS,
  ENTRADAS_PROPOSITALMENTE_INVALIDAS,
  blocosJsonDocs,
  entradasDeCalculo,
  lerJson,
} from '../auxiliares/oficiais.js';

const decimal = new RegExp(PADRAO_DECIMAL);

/** Todos os erros do spec oficial são "number" recebendo decimal em texto (divergência documentada). */
function soDecimaisEmTexto(dados: unknown, schema: string) {
  const erros = validarOficial(schema, dados);
  expect(erros.length).toBeGreaterThan(0);
  for (const e of erros) {
    const valor = valorEm(dados, e.instancePath);
    expect(`${e.instancePath} ${e.keyword} ${JSON.stringify(e.params)} ${String(valor)}`).toMatch(/ type \{"type":"number"\} /);
    expect(typeof valor).toBe('string');
    expect(valor as string).toMatch(decimal);
  }
}

describe('entradas de cálculo oficiais (OperacaoInput)', () => {
  const validas = entradasDeCalculo().filter((f) => !ENTRADAS_PROPOSITALMENTE_INVALIDAS.includes(f));

  it('existem 32 entradas válidas', () => {
    expect(validas).toHaveLength(32);
  });

  for (const arquivo of validas) {
    it(arquivo.replace('entradas/calculoscorretos/', ''), () => {
      const dados = lerJson(arquivo);
      expect(resumirErros(validarCorrigido('OperacaoInput', dados))).toEqual([]);
      // No spec oficial, a única diferença admitida é "ncm"/"nbs": null nos itens.
      for (const e of validarOficial('OperacaoInput', dados)) {
        expect(e.instancePath).toMatch(/^\/itens\/\d+\/(ncm|nbs)$/);
        expect(valorEm(dados, e.instancePath)).toBeNull();
      }
    });
  }

  it('observabilidade/entrada.json: só os erros propositais do teste oficial', () => {
    const erros = validarCorrigido('OperacaoInput', lerJson(ENTRADAS_PROPOSITALMENTE_INVALIDAS[0]!));
    expect(erros.map((e) => `${e.instancePath.replace(/\/itens\/\d+/, '/itens/N')} ${e.keyword}`).sort()).toEqual([
      '/itens/N/baseCalculo minimum',
      '/itens/N/cst maxLength',
      '/itens/N/impostoSeletivo/baseCalculo minimum',
      '/itens/N/impostoSeletivo/cClassTrib maxLength',
      '/itens/N/impostoSeletivo/quantidade minimum',
    ]);
  });

  it('observabilidade/entrada_com_erro_422.json: município fora do limite', () => {
    const erros = validarCorrigido('OperacaoInput', lerJson(ENTRADAS_PROPOSITALMENTE_INVALIDAS[1]!));
    expect(erros.map((e) => `${e.instancePath} ${e.keyword}`)).toEqual(['/municipio maximum']);
  });
});

describe('saídas oficiais', () => {
  for (const c of CENARIOS_COMPRAS_GOVERNAMENTAIS) {
    it(`${c.nome}: ROCDomain e ObservabilidadeROCDomain`, () => {
      const rg = lerJson(c.saidaRegimeGeral);
      const obs = lerJson(c.saidaObservabilidade);
      expect(resumirErros(validarCorrigido('ROCDomain', rg))).toEqual([]);
      expect(resumirErros(validarCorrigido('ObservabilidadeROCDomain', obs))).toEqual([]);
      soDecimaisEmTexto(rg, 'ROCDomain');
      soDecimaisEmTexto(obs, 'ObservabilidadeROCDomain');
    });
  }

  it('saidas/Teste_Varios_Itens.json (gabarito de regressão)', () => {
    const dados = lerJson('saidas/Teste_Varios_Itens.json');
    expect(resumirErros(validarCorrigido('ROCDomain', dados))).toEqual([]);
    soDecimaisEmTexto(dados, 'ROCDomain');
  });

  it('entradas/xml/entrada.json (ROC usado na geração de XML)', () => {
    const dados = lerJson('entradas/xml/entrada.json');
    expect(resumirErros(validarCorrigido('ROCDomain', dados))).toEqual([]);
    soDecimaisEmTexto(dados, 'ROCDomain');
  });
});

describe('outros exemplos oficiais', () => {
  it('entradas/pedagio/entrada.json (PedagioInput)', () => {
    const dados = lerJson('entradas/pedagio/entrada.json');
    expect(resumirErros(validarOficial('PedagioInput', dados))).toEqual([]);
    expect(resumirErros(validarCorrigido('PedagioInput', dados))).toEqual([]);
  });

  const [operacao, respostaResumida, base, respostaBase] = blocosJsonDocs().map((b) => JSON.parse(b) as unknown);

  it('docs/exemplos.md: operacao.json', () => {
    expect(resumirErros(validarOficial('OperacaoInput', operacao))).toEqual([]);
  });

  it('docs/exemplos.md: resposta resumida da observabilidade', () => {
    expect(resumirErros(validarCorrigido('ObservabilidadeROCDomain', respostaResumida))).toEqual([]);
    soDecimaisEmTexto(respostaResumida, 'ObservabilidadeROCDomain');
  });

  it('docs/exemplos.md: base.json usa "natureza": "bem" (fora do enum oficial)', () => {
    expect(resumirErros(validarCorrigido('BaseCalculoUnificadaInput', base))).toEqual([]);
    expect(validarOficial('BaseCalculoUnificadaInput', base).map((e) => `${e.instancePath} ${e.keyword}`)).toEqual([
      '/natureza enum',
    ]);
  });

  it('docs/exemplos.md: resposta da base unificada (números de verdade)', () => {
    expect(resumirErros(validarOficial('BaseCalculoUnificadaOutput', respostaBase))).toEqual([]);
  });
});
