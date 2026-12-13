// Gera test/tipos/exemplos-tipados.gerado.ts: cada exemplo oficial (exemplos/oficiais)
// vira uma constante com `satisfies <Tipo do SDK>`. Assim, `tsc --noEmit` prova que
// os tipos TypeScript aceitam os payloads oficiais (inclusive propriedades a mais,
// que o TypeScript recusa em literais). O arquivo gerado não é versionado.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const oficiais = join(raiz, 'exemplos', 'oficiais');
const saida = join(raiz, 'test', 'tipos', 'exemplos-tipados.gerado.ts');

/** Entradas que os testes oficiais usam justamente por serem inválidas. */
const PROPOSITALMENTE_INVALIDAS = new Set([
  'entradas/calculoscorretos/observabilidade/entrada.json',
  'entradas/calculoscorretos/observabilidade/entrada_com_erro_422.json',
]);

function listar(relDir, extensao) {
  return readdirSync(join(oficiais, relDir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith(extensao))
    .map((e) => relative(oficiais, join(e.parentPath, e.name)).split(sep).join('/'))
    .sort();
}

const lerTexto = (rel) => readFileSync(join(oficiais, rel), 'utf8');

/** @type {{ origem: string; tipo: string; json: unknown }[]} */
const itens = [];

for (const arq of listar('entradas/calculoscorretos', '.json')) {
  if (PROPOSITALMENTE_INVALIDAS.has(arq)) continue;
  let tipo = 'OperacaoInput';
  if (arq.endsWith('_output_regime_geral.json')) tipo = 'ROCDomain';
  else if (arq.endsWith('_output_observabilidade.json')) tipo = 'ObservabilidadeROCDomain';
  itens.push({ origem: arq, tipo, json: JSON.parse(lerTexto(arq)) });
}
itens.push({ origem: 'entradas/pedagio/entrada.json', tipo: 'PedagioInput', json: JSON.parse(lerTexto('entradas/pedagio/entrada.json')) });
itens.push({ origem: 'entradas/xml/entrada.json', tipo: 'ROCDomain', json: JSON.parse(lerTexto('entradas/xml/entrada.json')) });
/** Cópia profunda sem as chaves indicadas. */
function semChaves(valor, chaves) {
  if (Array.isArray(valor)) return valor.map((v) => semChaves(v, chaves));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor)
        .filter(([k]) => !chaves.includes(k))
        .map(([k, v]) => [k, semChaves(v, chaves)]),
    );
  }
  return valor;
}

/**
 * saidas/Teste_Varios_Itens.json e entradas/xml/entrada.json trazem "memoriaCalculo"
 * dentro de gCBS/gIBSUF/gIBSMun (formato antigo). A API atual (1.7.3) e o OpenAPI o
 * colocam em IBSCBS.memoriaCalculo; o teste oficial de regressão ignora "memoriaCalculo".
 * Só essas ocorrências antigas são removidas.
 */
function semMemoriaFormatoAntigo(valor, pai = '') {
  if (Array.isArray(valor)) return valor.map((v) => semMemoriaFormatoAntigo(v, pai));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor)
        .filter(([k]) => !(k === 'memoriaCalculo' && ['gCBS', 'gIBSUF', 'gIBSMun'].includes(pai)))
        .map(([k, v]) => [k, semMemoriaFormatoAntigo(v, k)]),
    );
  }
  return valor;
}
const ultimo = itens.at(-1);
if (ultimo?.origem !== 'entradas/xml/entrada.json') throw new Error('ordem inesperada');
ultimo.json = semMemoriaFormatoAntigo(ultimo.json);
ultimo.origem += ' (sem "memoriaCalculo" no formato antigo)';
itens.push({
  origem: 'saidas/Teste_Varios_Itens.json (sem "memoriaCalculo" no formato antigo)',
  tipo: 'ROCDomain',
  json: semMemoriaFormatoAntigo(JSON.parse(lerTexto('saidas/Teste_Varios_Itens.json'))),
});

const blocos = [...lerTexto('docs/exemplos.md').matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);
const tiposDocs = ['OperacaoInput', 'ObservabilidadeROCDomain', 'BaseCalculoUnificadaInput', 'BaseCalculoUnificadaOutput'];
if (blocos.length !== tiposDocs.length) {
  throw new Error(`docs/exemplos.md: esperados ${tiposDocs.length} blocos json, encontrados ${blocos.length}`);
}
// A documentação oficial abrevia trechos com { "...": "..." }; essas chaves são removidas.
blocos.forEach((b, i) =>
  itens.push({ origem: `docs/exemplos.md (bloco json ${i + 1})`, tipo: tiposDocs[i], json: semChaves(JSON.parse(b), ['...']) }),
);

const tipos = [...new Set(itens.map((i) => i.tipo))].sort();
const linhas = [
  '// ARQUIVO GERADO por scripts/gerar-exemplos-tipados.mjs. Não edite.',
  '// Cada exemplo oficial (exemplos/oficiais) precisa satisfazer o tipo do SDK.',
  `import type { ${tipos.join(', ')} } from '../../src/tipos.js';`,
  '',
];
itens.forEach((item, i) => {
  linhas.push(`// ${item.origem}`);
  linhas.push(`export const exemplo${String(i + 1).padStart(2, '0')} = ${JSON.stringify(item.json)} satisfies ${item.tipo};`);
  linhas.push('');
});

mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, linhas.join('\n'));
console.log(`gerar-exemplos-tipados: ${itens.length} exemplos oficiais -> ${relative(raiz, saida).split(sep).join('/')}`);
