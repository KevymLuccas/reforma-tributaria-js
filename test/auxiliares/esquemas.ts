// Validadores JSON Schema (ajv, draft 2020-12, como o OpenAPI 3.1 oficial) para
// o spec oficial intocado e para o spec com as correções documentadas.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { ErrorObject } from 'ajv';
import { aplicarCorrecoes } from '../../scripts/correcoes-openapi.mjs';
import { RAIZ_PROJETO } from './oficiais.js';

const require = createRequire(import.meta.url);
type ClasseAjv = new (opcoes: object) => {
  addSchema(s: object): unknown;
  getSchema(ref: string): ((d: unknown) => boolean) & { errors?: ErrorObject[] | null } | undefined;
};
const Ajv2020 = require('ajv/dist/2020') as { default: ClasseAjv };
const adicionarFormatos = require('ajv-formats') as { default: (ajv: unknown) => void };

export interface SpecOpenApi {
  paths: Record<string, Record<string, Record<string, unknown>>>;
  components: { schemas: Record<string, { properties?: Record<string, { type?: unknown }> }> };
}

export const SPEC_OFICIAL = JSON.parse(
  readFileSync(join(RAIZ_PROJETO, 'openapi', 'calculadora-rtc-regime-regular.json'), 'utf8'),
) as SpecOpenApi;
export const SPEC_CORRIGIDO = aplicarCorrecoes(SPEC_OFICIAL) as SpecOpenApi;

export type Validador = (schema: string, dados: unknown) => ErrorObject[];

function criarValidador(spec: SpecOpenApi): Validador {
  const ajv = new Ajv2020.default({ strict: false, allErrors: true });
  adicionarFormatos.default(ajv);
  ajv.addSchema({ $id: 'rtc', components: spec.components });
  return (schema, dados) => {
    const v = ajv.getSchema(`rtc#/components/schemas/${schema}`);
    if (!v) throw new Error(`schema inexistente: ${schema}`);
    return v(dados) ? [] : [...(v.errors ?? [])];
  };
}

export const validarOficial = criarValidador(SPEC_OFICIAL);
export const validarCorrigido = criarValidador(SPEC_CORRIGIDO);

/** Valor no JSON apontado por um instancePath do ajv. */
export function valorEm(dados: unknown, caminho: string): unknown {
  return caminho
    .split('/')
    .slice(1)
    .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], dados);
}

export function resumirErros(erros: ErrorObject[]): string[] {
  return erros.map((e) => `${e.instancePath} ${e.message ?? ''}`);
}
