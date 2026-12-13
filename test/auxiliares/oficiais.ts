// Acesso aos exemplos oficiais copiados (byte a byte) do repositório da Receita
// Federal para exemplos/oficiais/ (ver exemplos/oficiais/LEIAME.md).
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ_PROJETO = fileURLToPath(new URL('../../', import.meta.url));
export const RAIZ_OFICIAIS = join(RAIZ_PROJETO, 'exemplos', 'oficiais');

export function lerBytes(rel: string): Uint8Array {
  return new Uint8Array(readFileSync(join(RAIZ_OFICIAIS, rel)));
}

export function lerTexto(rel: string): string {
  return readFileSync(join(RAIZ_OFICIAIS, rel), 'utf8');
}

export function lerJson<T = unknown>(rel: string): T {
  return JSON.parse(lerTexto(rel)) as T;
}

/** Lista, em ordem, os arquivos (caminhos relativos com "/") sob um diretório dos exemplos oficiais. */
export function listar(relDir: string, extensao: string): string[] {
  const base = join(RAIZ_OFICIAIS, relDir);
  return readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(extensao))
    .map((e) => relative(RAIZ_OFICIAIS, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}

/** Blocos ```json de docs/exemplos.md (0 = operacao.json, 1 = resposta resumida, 2 = base.json, 3 = resposta da base). */
export function blocosJsonDocs(): string[] {
  return [...lerTexto('docs/exemplos.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
}

const DIR_COMPRAS = 'entradas/calculoscorretos/compras-governamentais/testes';

/** Cenários oficiais de compras governamentais com entrada e as duas saídas esperadas. */
export const CENARIOS_COMPRAS_GOVERNAMENTAIS = [
  'cenario_01_uniao',
  'cenario_02_estado',
  'cenario_03_distrito_federal',
  'cenario_04_municipio',
  'cenario_05_consorcio',
  'cenario_06_comite_gestor',
].map((nome) => ({
  nome,
  entrada: `${DIR_COMPRAS}/${nome}_input.json`,
  saidaRegimeGeral: `${DIR_COMPRAS}/${nome}_output_regime_geral.json`,
  saidaObservabilidade: `${DIR_COMPRAS}/${nome}_output_observabilidade.json`,
}));

export const ENTRADAS_COMPRAS_INVALIDAS = [
  `${DIR_COMPRAS}/cenario_00_tipo_ente_invalido_input.json`,
  `${DIR_COMPRAS}/cenario_00_tipo_operacao_invalido_input.json`,
];

/** Todas as entradas de cálculo (OperacaoInput) dos exemplos oficiais. */
export function entradasDeCalculo(): string[] {
  return listar('entradas/calculoscorretos', '.json').filter((f) => !f.includes('_output_'));
}

/**
 * Entradas oficiais propositalmente inválidas (usadas pelos testes oficiais de
 * observabilidade para provocar INCONSISTENCIA_ENTRADA ou HTTP 4xx).
 */
export const ENTRADAS_PROPOSITALMENTE_INVALIDAS = [
  'entradas/calculoscorretos/observabilidade/entrada.json',
  'entradas/calculoscorretos/observabilidade/entrada_com_erro_422.json',
];

export const TIPOS_XML_GERACAO = ['nfe', 'nfce', 'cte', 'cte-simplificado', 'bpe', 'bpe-tm', 'nf3e'] as const;

/** XMLs válidos oficiais: xml/<tipo>/valido/<subtipo>/*.xml */
export function xmlsValidos(): { arquivo: string; tipo: string; subtipo: 'grupo' | 'nota' }[] {
  return listar('xml', '.xml').map((arquivo) => {
    const [, tipo, , subtipo] = arquivo.split('/');
    return { arquivo, tipo: tipo!, subtipo: subtipo as 'grupo' | 'nota' };
  });
}

export function iguaisBytes(a: Uint8Array, b: Uint8Array): boolean {
  return Buffer.from(a).equals(Buffer.from(b));
}
