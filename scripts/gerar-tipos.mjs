#!/usr/bin/env node
// Gera src/gerado/openapi.ts a partir do OpenAPI oficial da calculadora.
//
// Uso:
//   node scripts/gerar-tipos.mjs                 -> usa openapi/calculadora-rtc-regime-regular.json
//   node scripts/gerar-tipos.mjs --baixar [url]  -> antes, baixa o OpenAPI da calculadora em execução
//                                                   (padrão http://localhost:8080/api)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import { aplicarCorrecoes } from './correcoes-openapi.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const arquivoSpec = resolve(raiz, 'openapi', 'calculadora-rtc-regime-regular.json');
export const arquivoVersao = resolve(raiz, 'openapi', 'versao.json');
export const arquivoSaida = resolve(raiz, 'src', 'gerado', 'openapi.ts');

/** Conteúdo de src/gerado/openapi.ts para um spec oficial e a versão da calculadora. */
export async function gerarConteudoTipos(specOficial, versao) {
  const ast = await openapiTS(aplicarCorrecoes(specOficial), { alphabetize: true });
  const cabecalho = `/* eslint-disable */
// ARQUIVO GERADO AUTOMATICAMENTE por scripts/gerar-tipos.mjs. NÃO EDITE À MÃO.
// Fonte: OpenAPI oficial (/api/api-docs) da Calculadora de Tributos RTC da
// Receita Federal, versão ${versao.versaoApp} (banco ${versao.versaoDb}).
// Repositório oficial: https://github.com/ReceitaFederal/calculadora-rtc-regime-regular (licença MIT).
// Com as correções documentadas em scripts/correcoes-openapi.mjs (listas, decimais
// serializados como texto, "natureza" em minúsculas e ncm/nbs nulos nos itens).

`;
  return cabecalho + astToString(ast);
}

async function principal() {
  const args = process.argv.slice(2);
  if (args[0] === '--baixar') {
    const base = (args[1] ?? 'http://localhost:8080/api').replace(/\/+$/, '');
    const resp = await fetch(`${base}/api-docs`);
    if (!resp.ok) throw new Error(`Falha ao baixar ${base}/api-docs: HTTP ${resp.status}`);
    const spec = await resp.json();
    const versao = await (await fetch(`${base}/calculadora/dados-abertos/versao`)).json();
    await mkdir(dirname(arquivoSpec), { recursive: true });
    await writeFile(arquivoSpec, JSON.stringify(spec, null, 2) + '\n');
    await writeFile(arquivoVersao, JSON.stringify(versao, null, 2) + '\n');
    console.log(`OpenAPI salvo (calculadora ${versao.versaoApp}, banco ${versao.versaoDb})`);
  }

  const specOficial = JSON.parse(await readFile(arquivoSpec, 'utf8'));
  const versao = JSON.parse(await readFile(arquivoVersao, 'utf8'));
  await mkdir(dirname(arquivoSaida), { recursive: true });
  await writeFile(arquivoSaida, await gerarConteudoTipos(specOficial, versao));
  console.log('Tipos gerados em src/gerado/openapi.ts');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await principal();
}
