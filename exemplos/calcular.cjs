// Exemplo (CommonJS): cálculo com observabilidade de uma operação oficial de exemplo.
//   npm run build && node exemplos/calcular.cjs
// URL da API: RTC_BASE_URL (padrão http://localhost:8080/api).
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { CalculadoraRTC } = require('reforma-tributaria-js');

async function main() {
  const rtc = new CalculadoraRTC({ baseUrl: process.env.RTC_BASE_URL || 'http://localhost:8080/api' });

  // Entrada oficial da documentação de observabilidade (itens com e sem erro).
  const entrada = readFileSync(join(__dirname, 'oficiais', 'entradas', 'calculoscorretos', 'observabilidade', 'entrada.json'));
  const resultado = await rtc.calcularRegimeGeralComObservabilidade(entrada);

  for (const objeto of resultado.objetos || []) {
    const erros = (objeto.erros || []).map((e) => `${e.code} ${e.title}`).join('; ');
    console.log(`item ${objeto.nObj}: ${objeto.estadoItem}${erros ? ` (${erros})` : ''}`);
  }
}

main().catch((erro) => {
  console.error(erro.message);
  process.exitCode = 1;
});
