// Smoke test do build ESM: import pelo nome do pacote (auto-referência via "exports").
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import * as pacote from 'reforma-tributaria-js';

const require = createRequire(import.meta.url);
const versaoPkg = require('../package.json').version;
const resolvido = fileURLToPath(import.meta.resolve('reforma-tributaria-js'));

assert.match(resolvido.replaceAll('\\', '/'), /\/dist\/esm\/index\.js$/, 'import deve resolver para dist/esm');
assert.equal(typeof pacote.CalculadoraRTC, 'function');
assert.equal(pacote.VERSAO_PACOTE, versaoPkg);
assert.equal(Object.keys(pacote.OPERACOES).length, 53);
const c = new pacote.CalculadoraRTC();
assert.equal(c.baseUrl, 'http://localhost:8080/api');

// O mesmo objeto não deve ser compartilhado entre ESM e CJS, mas ambos funcionam.
const cjs = require('reforma-tributaria-js');
assert.equal(typeof cjs.CalculadoraRTC, 'function');
assert.notEqual(cjs.CalculadoraRTC, pacote.CalculadoraRTC);

console.log('smoke ESM: ok (import -> dist/esm)');