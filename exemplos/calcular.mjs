// Exemplo (ESM): calcula uma operação oficial de exemplo na calculadora oficial rodando.
//   npm run build && node exemplos/calcular.mjs
// URL da API: RTC_BASE_URL (padrão http://localhost:8080/api).
import { readFile } from 'node:fs/promises';
import { CalculadoraRTC, ErroHttpRTC } from 'reforma-tributaria-js';

const rtc = new CalculadoraRTC({ baseUrl: process.env.RTC_BASE_URL ?? 'http://localhost:8080/api' });

const versao = await rtc.versao();
console.log(`calculadora oficial ${versao.versaoApp} (base ${versao.versaoDb})`);

// Entrada oficial (exemplos/oficiais), enviada byte a byte.
const entrada = await readFile(new URL('./oficiais/entradas/calculoscorretos/Teste_011002_1.json', import.meta.url));
const { dados, avisoDadosSimulados } = await rtc.requisitar('calcularTributos', { corpo: entrada });
const item = dados.objetos?.[0]?.tribCalc?.IBSCBS;
console.log(`item 1: CST ${item?.CST} / cClassTrib ${item?.cClassTrib}`);
console.log(`  base ${item?.gIBSCBS?.vBC}  CBS ${item?.gIBSCBS?.gCBS?.vCBS}  IBS ${item?.gIBSCBS?.vIBS}`);
if (avisoDadosSimulados) console.log(`  aviso: ${avisoDadosSimulados.descricao}`);

// Erros da API viram ErroHttpRTC, com o problem+json da calculadora.
try {
  await rtc.consultarErro('NAO-EXISTE');
} catch (erro) {
  if (erro instanceof ErroHttpRTC) console.log(`erro esperado: HTTP ${erro.status}`);
  else throw erro;
}
