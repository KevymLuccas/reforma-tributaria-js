import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CAMPOS_ITEM_QUE_ACEITAM_NULL,
  ENDPOINTS_QUE_RETORNAM_LISTA,
  aplicarCorrecoes,
  schemaTemDecimaisEmTexto,
} from '../../scripts/correcoes-openapi.mjs';
import { arquivoSaida, arquivoVersao, gerarConteudoTipos } from '../../scripts/gerar-tipos.mjs';
import { SPEC_CORRIGIDO, SPEC_OFICIAL, type SpecOpenApi } from '../auxiliares/esquemas.js';

type Conteudo = { responses: Record<string, { content: Record<string, { schema: { type?: string } }> }> };
const respostaGet = (spec: SpecOpenApi, caminho: string) =>
  (spec.paths[caminho]!['get'] as unknown as Conteudo).responses['200']!.content['application/json']!.schema;

describe('correções sobre o OpenAPI oficial', () => {
  it('não altera o spec original', () => {
    const antes = JSON.stringify(SPEC_OFICIAL);
    aplicarCorrecoes(SPEC_OFICIAL);
    expect(JSON.stringify(SPEC_OFICIAL)).toBe(antes);
  });

  it('27 endpoints GET passam a devolver array (no oficial: objeto único)', () => {
    expect(ENDPOINTS_QUE_RETORNAM_LISTA).toHaveLength(27);
    for (const caminho of ENDPOINTS_QUE_RETORNAM_LISTA) {
      expect(respostaGet(SPEC_OFICIAL, caminho).type, caminho).not.toBe('array');
      expect(respostaGet(SPEC_CORRIGIDO, caminho).type, caminho).toBe('array');
    }
  });

  it('decimais dos *Domain passam a ser texto; demais schemas ficam intactos', () => {
    let convertidos = 0;
    for (const [nome, schema] of Object.entries(SPEC_OFICIAL.components.schemas)) {
      const corrigido = SPEC_CORRIGIDO.components.schemas[nome]!;
      for (const [prop, def] of Object.entries(schema.properties ?? {})) {
        const novo = corrigido.properties![prop]!;
        if (def.type === 'number' && schemaTemDecimaisEmTexto(nome)) {
          expect(novo.type, `${nome}.${prop}`).toBe('string');
          convertidos++;
        } else if (!(nome === 'ItemOperacaoInput' && CAMPOS_ITEM_QUE_ACEITAM_NULL.includes(prop))) {
          expect(novo.type, `${nome}.${prop}`).toEqual(def.type);
        }
      }
    }
    expect(convertidos).toBeGreaterThan(50);
  });

  it('natureza aceita bem/servico; ncm/nbs aceitam null', () => {
    const s = SPEC_CORRIGIDO.components.schemas;
    expect((s['BaseCalculoUnificadaInput']!.properties!['natureza'] as { enum: string[] }).enum).toEqual([
      'BEM',
      'SERVICO',
      'bem',
      'servico',
    ]);
    expect(s['ItemOperacaoInput']!.properties!['ncm']!.type).toEqual(['string', 'null']);
    expect(s['ItemOperacaoInput']!.properties!['nbs']!.type).toEqual(['string', 'null']);
  });

  it('falha alto se o spec oficial mudar e a correção ficar desatualizada', () => {
    const semRota = structuredClone(SPEC_OFICIAL);
    delete semRota.paths['/calculadora/dados-abertos/ufs'];
    expect(() => aplicarCorrecoes(semRota)).toThrow(/Correção desatualizada/);
  });

  it('src/gerado/openapi.ts está em dia com o spec e as correções', async () => {
    const versao = JSON.parse(readFileSync(arquivoVersao, 'utf8')) as object;
    const esperado = await gerarConteudoTipos(SPEC_OFICIAL, versao);
    expect(readFileSync(arquivoSaida, 'utf8').replace(/\r\n/g, '\n')).toBe(esperado);
  });
});
