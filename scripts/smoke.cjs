// Smoke test do build CommonJS: require() pelo nome do pacote (auto-referência via "exports").
'use strict';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const pacote = require('reforma-tributaria-js');
const versaoPkg = require('reforma-tributaria-js/package.json').version;

assert.equal(typeof pacote.CalculadoraRTC, 'function', 'CalculadoraRTC deve ser exportada');
assert.equal(pacote.VERSAO_PACOTE, versaoPkg);
assert.ok(require.resolve('reforma-tributaria-js').includes(`${path.sep}dist${path.sep}cjs${path.sep}`), 'require deve resolver para dist/cjs');
const c = new pacote.CalculadoraRTC({ baseUrl: 'http://localhost:8080/api/' });
assert.equal(c.baseUrl, 'http://localhost:8080/api');
assert.equal(typeof c.calcularRegimeGeral, 'function');
assert.ok(new pacote.ErroHttpRTC({ status: 400, metodo: 'GET', url: 'u', corpo: '', headers: new Headers() }) instanceof pacote.ErroRTC);
assert.equal(pacote.interpretarAvisoDadosSimulados('6').nome, 'CASO_CALCULOS_SIMULADOS');
assert.equal(Object.keys(pacote.OPERACOES).length, 53);

const saida = execFileSync(process.execPath, [path.join(__dirname, '..', 'dist', 'esm', 'cli.js'), '--version'], { encoding: 'utf8' });
assert.equal(saida.trim(), versaoPkg);

console.log(`smoke CJS: ok (require -> dist/cjs, CLI --version = ${saida.trim()})`);