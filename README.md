# reforma-tributaria-js

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-ESM%20%2B%20CJS-3178c6.svg)](#instalação)
[![Dependências](https://img.shields.io/badge/depend%C3%AAncias-0-brightgreen.svg)](package.json)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![Calculadora testada](https://img.shields.io/badge/calculadora%20oficial-1.7.3%20%2F%20V0074-informational.svg)](#testes)
[![Não oficial](https://img.shields.io/badge/projeto-n%C3%A3o%20oficial-lightgrey.svg)](#aviso)

SDK TypeScript e CLI para a **Calculadora de Tributos da Reforma Tributária do Consumo (CBS, IBS e IS)**, publicada em código aberto pela Receita Federal do Brasil.

<p align="center"><img src="docs/terminal.png" alt="reforma-tributaria-js rodando no terminal" width="90%"></p>

## A reforma em 3 linhas

1. A Lei Complementar nº 214/2025 institui o IBS (estados, DF e municípios), a CBS (União) e o Imposto Seletivo (IS), que vão tributar o consumo.
2. 2026 é um ano de teste, com CBS de 0,9% e IBS de 0,1%, compensáveis com PIS/Cofins. Em 2027 a CBS passa a valer de fato e os dispositivos do PIS/Cofins são revogados (veja o [cronograma](#cronograma-de-transição)).
3. A Receita Federal publica uma calculadora oficial que calcula os tributos de cada operação e monta e valida os grupos IBS/CBS/IS dos documentos fiscais eletrônicos. Esta biblioteca conversa com ela.

## Aviso

> **Este é um projeto NÃO OFICIAL.** Ele não tem vínculo com a Receita Federal, o Serpro ou qualquer órgão público, nem é endossado por eles. Ele é só um cliente da API da calculadora oficial. Os cálculos são todos feitos pela calculadora oficial, que roda na sua máquina; esta biblioteca não recalcula nada.
>
> **Não é consultoria tributária.** Nada aqui é orientação fiscal, contábil ou jurídica. Confirme sempre na legislação e com um profissional habilitado.

## O que tem aqui

- **Cliente tipado** `CalculadoraRTC`, com um método para cada uma das 53 operações do OpenAPI oficial. Os tipos são gerados do próprio OpenAPI, e as respostas trazem versão da calculadora, versão da base e avisos de dados simulados. Também tem timeout, novas tentativas e erros claros.
- **CLI** `reforma-tributaria`: `calcular`, `versao`, `base-unificada`, `pedagio`, `gerar-xml`, `validar-xml` e `erro`.
- **Script para baixar a calculadora oficial** direto da fonte da Receita, além de um `docker-compose.yml` que a executa. A calculadora **não** é redistribuída.
- **Exemplos oficiais** (entradas, saídas esperadas e XMLs) copiados byte a byte do repositório oficial, com atribuição. Veja [`exemplos/oficiais/LEIAME.md`](exemplos/oficiais/LEIAME.md).
- Zero dependências em tempo de execução, ESM e CommonJS, licença MIT.

## Instalação

> O pacote ainda **não foi publicado no npm**. Até lá, gere o pacote a partir do código:
>
> ```bash
> git clone <url-deste-repositório> reforma-tributaria-js
> cd reforma-tributaria-js
> npm ci && npm run build && npm pack
> # no seu projeto:
> npm install ../reforma-tributaria-js/reforma-tributaria-js-0.1.0.tgz
> ```

Depois de publicado:

```bash
npm install reforma-tributaria-js
```

Requisitos: Node.js 20 ou mais novo. A biblioteca só usa `fetch`, `AbortController` e timers. Ela foi testada localmente apenas no Node 26.

## Rodando a calculadora oficial

A calculadora é uma aplicação Java (Spring Boot) da Receita Federal. O **pacote offline oficial** traz o `.jar`, a base SQLite e o código-fonte. Este projeto só ajuda a baixá-lo da fonte oficial e a executá-lo.

### 1. Baixar o pacote oficial

```bash
npm run calculadora:baixar
# opcional: conferir a integridade do pacote testado neste projeto
npm run calculadora:baixar -- --sha256 3e00831630ed12cde4631289c7b494eaa0721fabc8f650c2f211ad431c4309b6
```

O script consulta o endpoint oficial de download, que é o mesmo usado pelo site da calculadora e está definido em `DownloadController` no código-fonte oficial:

```
GET https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/download/url?platform=jar
```

Esse endpoint devolve a URL do `calculadora-jar.zip`, que precisa ser `https` em um domínio `gov.br`; qualquer outra resposta é recusada. Em seguida, o script baixa o arquivo, calcula o SHA-256, extrai em `./calculadora-oficial/` (ignorada pelo git) e confere se `api-regime-geral.jar` e `calculadora/db/calculadora-pro.db` estão lá.

Pacote testado neste projeto: 82.862.271 bytes, SHA-256 `3e00831630ed12cde4631289c7b494eaa0721fabc8f650c2f211ad431c4309b6`, versão `1.7.3-a286b4b3`, base `V0074`. A Receita pode publicar pacotes novos nessa mesma URL. Quando isso acontecer, o script avisa que o pacote é diferente do testado.

### 2a. Executar com Java 25

```bash
cd calculadora-oficial
java -Dspring.profiles.active=offline -jar api-regime-geral.jar
```

### 2b. Executar com Docker

```bash
docker compose up -d        # ou: npm run calculadora:subir
docker compose down         # ou: npm run calculadora:descer
```

O `docker-compose.yml` usa a imagem pública `eclipse-temurin:25-jre` e monta `./calculadora-oficial` como somente leitura. O comando é o mesmo da opção 2a. **Esse compose não foi testado neste projeto, porque não havia Docker no ambiente.** O que foi testado foi o mesmo comando `java` com um JDK 25, sobre o pacote baixado pelo script.

A API fica em `http://localhost:8080/api`, com o Swagger em `http://localhost:8080/api/swagger-ui.html`.

## Uso: SDK

```ts
import { CalculadoraRTC, ErroHttpRTC } from 'reforma-tributaria-js';
// CommonJS: const { CalculadoraRTC } = require('reforma-tributaria-js');

const rtc = new CalculadoraRTC({ baseUrl: 'http://localhost:8080/api' });

const versao = await rtc.versao();
console.log(versao.versaoApp, versao.versaoDb); // ex.: 1.7.3-a286b4b3 V0074

// Mesmo formato de exemplos/oficiais/entradas/calculoscorretos/Teste_011002_1.json
const roc = await rtc.calcularRegimeGeral({
  id: '6194602ea71cbf9431c236de4409d920',
  versao: '0.0.1',
  dataHoraEmissao: '2026-01-01T09:50:05-03:00',
  municipio: 4314902,
  uf: 'RS',
  itens: [{ numero: 1, nbs: '114052200', cst: '011', cClassTrib: '011002', baseCalculo: 200, quantidade: 1, unidade: 'UN' }],
});
const ibscbs = roc.objetos?.[0]?.tribCalc?.IBSCBS;
console.log(ibscbs?.gIBSCBS?.vBC, ibscbs?.gIBSCBS?.gCBS?.vCBS, ibscbs?.gIBSCBS?.vIBS); // "200.00" "0.72" "0.08"

try {
  await rtc.consultarErro('NAO-EXISTE');
} catch (erro) {
  // erro.problema traz o problem+json (RFC 9457) quando a calculadora o envia; aqui o 404 vem sem corpo
  if (erro instanceof ErroHttpRTC) console.log(erro.status, erro.problema?.detail); // 404 undefined
}
```

Os valores decimais das respostas chegam **como texto** (`"200.00"`). É assim que a calculadora oficial serializa, e os tipos refletem isso.

### Resposta completa: headers, versões e avisos

Para obter, além do corpo, os headers `x-calc-app-version`, `x-calc-db-version` e `x-warning-dados-simulados`, use `requisitar` com o nome da operação (o `operationId` do OpenAPI oficial):

```ts
import { readFile } from 'node:fs/promises';

const corpo = await readFile('minha-operacao.json'); // enviado byte a byte
const r = await rtc.requisitar('calcularTributos', { corpo });
r.status;               // 200
r.versaoApp;            // "1.7.3-a286b4b3"
r.versaoDb;             // "V0074"
r.avisoDadosSimulados;  // { codigo: 6, nome: 'CASO_CALCULOS_SIMULADOS', descricao: '...' }
r.dados;                // ROCDomain, tipado
```

O aviso `x-warning-dados-simulados` (códigos 1 a 6, conforme o OpenAPI oficial) indica que o cálculo usou alíquotas ou classificações **ainda não definidas em lei**, ou alíquotas informadas pelo usuário. Leve isso em conta antes de usar qualquer número.

#### Guarde a versão junto com a nota

Para conseguir explicar um valor numa revisão futura, grave junto com cada nota a versão da calculadora (`versaoApp`), a versão da base (`versaoDb`) e o aviso de dados simulados que vieram na resposta. Com a mesma entrada e as mesmas versões, o cálculo pode ser reproduzido depois.

```ts
const r = await rtc.requisitar('calcularTributos', { corpo });
await salvarNaNota(idNota, {
  calculadora: r.versaoApp,          // "1.7.3-a286b4b3"
  base: r.versaoDb,                  // "V0074"
  dadosSimulados: r.avisoDadosSimulados?.codigo ?? null,
  entrada: corpo.toString('utf8'),
});
```

`salvarNaNota` é só um exemplo: use a tabela ou o campo do seu próprio sistema.

### Observabilidade

`POST /regime-geral` rejeita a operação inteira se um item estiver errado. A versão com observabilidade responde 200 e informa o `estadoItem` de cada item: `CALCULADO`, `CALCULO_SIMULADO`, `INCONSISTENCIA_ENTRADA`, `NAO_IMPLEMENTADO` ou `FALHA_TECNICA`.

```ts
const obs = await rtc.calcularRegimeGeralComObservabilidade(operacao);
for (const item of obs.objetos ?? []) console.log(item.nObj, item.estadoItem, item.erros);
```

### Opções do cliente

```ts
new CalculadoraRTC({
  baseUrl: 'http://localhost:8080/api', // padrão
  timeoutMs: 30_000,                    // por tentativa; 0 desativa
  repetir: { tentativas: 2, atrasoInicialMs: 250, fator: 2, atrasoMaximoMs: 5_000, status: [502, 503, 504] }, // ou false
  headers: {},                          // enviados em todas as requisições
  fetch: globalThis.fetch,              // injetável (testes, proxy)
  aoReceberResposta: (info) => {},      // log de cada resposta HTTP
});
```

Erros: `ErroHttpRTC` (status diferente de 2xx, com `status`, `corpo` e `problema` em RFC 9457), `ErroTempoEsgotadoRTC`, `ErroRedeRTC` (por exemplo, calculadora desligada) e `ErroRespostaInvalidaRTC`. Todos estendem `ErroRTC`.

### Métodos

Há um método para cada operação do OpenAPI oficial. Os nomes dos tipos (`OperacaoInput`, `ROCDomain`, `PedagioInput`...) são os mesmos dos schemas oficiais. Para chegar a qualquer operação pelo `operationId`, use `requisitar`; a tabela de rotas fica em `OPERACOES`.

| Grupo | Métodos |
| --- | --- |
| Cálculo | `calcularRegimeGeral`, `calcularRegimeGeralComObservabilidade`, `consultarErro`, `calcularPedagio` |
| XML (grupos IBS/CBS/IS dos DF-e) | `gerarXml`, `validarXml`, `listarTiposXmlGeracao`, `listarTiposXmlValidacao` |
| Base de cálculo | `calcularBaseCalculoUnificada`, `calcularBaseCalculoUnificadaNfse`, `calcularBaseCalculoCbsIbsMercadorias`, `calcularBaseCalculoIsMercadorias` |
| NFS-e | `calcularBaseCalculoNfse`, `validarIndicadorOperacaoNfse`, `consultarLocalOperacaoNfse`, `listarIndicadoresOperacaoNfse`, `listarLocaisFornecimentoNfse`, `listarLocaisIncidenciaNfse`, `listarSituacoesClassificacoesNfse` |
| Dados abertos | `versao`, `listarUfs`, `listarMunicipios`, `listarSituacoesTributariasCbsIbs`, `listarSituacoesTributariasIs`, `listarSituacoesTributariasImpostoSeletivo`, `listarClassificacoesTributariasPorIdSituacao`, `listarClassificacoesTributariasCbsIbsPorCst`, `consultarClassificacaoTributariaCbsIbs`, `consultarValidadeClassificacaoTributariaPorDfe`, `listarClassificacoesTributariasCbsIbsPorAtores`, `listarClassificacoesTributariasImpostoSeletivo`, `listarClassificacoesTributariasImpostoSeletivoPorCst`, `consultarClassificacaoTributariaIs`, `listarClassificacoesTributariasPorNbs`, `validarNbsAplicavel`, `validarNcmAplicavel`, `consultarNcm`, `listarNcmsVigentes`, `consultarNbs`, `listarNbs`, `listarNbsAplicaveis`, `listarFundamentacoesLegais`, `consultarAliquotaUniao`, `consultarAliquotaUf`, `consultarAliquotaMunicipio`, `listarGruposDfe`, `listarGruposAtores`, `listarRedutoresCompraGovernamental`, `listarTransferenciasCbs`, `listarTransferenciasIbs`, `consultarNomenclatura` |
| Pacote offline | `statusVersaoOffline` |

Mais exemplos, que rodam contra a calculadora ligada: [`exemplos/calcular.mjs`](exemplos/calcular.mjs) (ESM) e [`exemplos/calcular.cjs`](exemplos/calcular.cjs) (CommonJS). Para rodá-los: `npm run build && node exemplos/calcular.mjs`.

## Uso: CLI

```bash
npx reforma-tributaria versao
npx reforma-tributaria calcular operacao.json
npx reforma-tributaria calcular operacao.json --observabilidade --compacto
cat operacao.json | npx reforma-tributaria calcular -
npx reforma-tributaria base-unificada base.json
npx reforma-tributaria pedagio pedagio.json
npx reforma-tributaria gerar-xml roc.json --tipo nfe
npx reforma-tributaria validar-xml nota.xml --tipo nfe --subtipo nota
npx reforma-tributaria erro REG-011
npx reforma-tributaria --help
```

- O arquivo vai para a calculadora **exatamente como está**, byte a byte.
- A resposta sai na saída padrão. A versão da calculadora e os avisos de dados simulados saem na saída de erro.
- URL: `--url http://localhost:8080/api` ou a variável `RTC_BASE_URL`. Timeout: `--timeout <ms>`.
- Códigos de saída: `0` ok, `1` erro da calculadora ou de rede (o corpo `problem+json` é impresso), `2` uso incorreto.

Exemplo real, com uma entrada oficial e a calculadora 1.7.3 ligada:

```text
$ npx reforma-tributaria calcular exemplos/oficiais/entradas/calculoscorretos/Teste_000001_1.json
HTTP 422: Dados do Imposto Seletivo devem ser informados para NCM 24021000 e data 2026-01-01
...
```

## Cronograma de transição

Fonte: **Lei Complementar nº 214, de 16 de janeiro de 2025** (texto compilado), <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm>. Só estão listados os dispositivos lidos para este README. Consulte o texto integral e suas alterações.

| Período | CBS | IBS | Observações |
| --- | --- | --- | --- |
| 2026 | 0,9% (art. 346) | 0,1% estadual (art. 343) | O valor recolhido de IBS e CBS é compensado com o PIS/Cofins devido (art. 348, I). O recolhimento fica dispensado para quem cumprir as obrigações acessórias (art. 348, § 1º). Essas alíquotas não se aplicam aos optantes do Simples Nacional (art. 348, III, "c"). |
| 2027 e 2028 | Alíquota fixada nos termos do art. 14, reduzida em 0,1 ponto percentual (art. 347) | 0,05% estadual + 0,05% municipal (art. 344) | Os dispositivos do PIS/Cofins listados no art. 542 ficam revogados a partir de 1º/1/2027 (arts. 542 e 544). |
| Alíquotas de referência | CBS de 2027 a 2035, por resolução do Senado Federal (art. 18, I) | IBS de 2029 a 2035, por resolução do Senado Federal (art. 18, II) | Regras de fixação nos arts. 353 a 369. |

O **Imposto Seletivo** foi instituído pelo art. 409, e o início da produção de efeitos de cada dispositivo segue o art. 544. A calculadora oficial informa por endpoint o que já está cadastrado na base para cada data.

Sobre a calculadora oficial (documentação `docs/exemplos.md` do repositório oficial): a partir de 2027 o campo `aliquotasNominais` é obrigatório (antes disso, é proibido), e os cálculos com alíquotas informadas saem como `CALCULO_SIMULADO`.

## Fontes oficiais

- Calculadora, regime regular (código, OpenAPI, testes, docs): <https://github.com/ReceitaFederal/calculadora-rtc-regime-regular>. Este projeto usa a tag `1.7.3`, commit `354241487cc78173aa4836084b4a29c4da29d353`.
- Outros repositórios oficiais relacionados: <https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional> e <https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse>. Eles não são cobertos por este cliente.
- Endpoint oficial de download do pacote offline: `https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/download/url?platform=jar`.
- LC 214/2025: <https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm>.

O OpenAPI oficial (`/api/api-docs` da calculadora 1.7.3) fica intocado em `openapi/calculadora-rtc-regime-regular.json`, e `openapi/versao.json` registra a versão testada. As correções descritas abaixo são aplicadas na hora de gerar os tipos (`npm run gerar:tipos`, que gera `src/gerado/openapi.ts`) e nos testes.

## Divergências entre o OpenAPI oficial e a API

Na calculadora 1.7.3 em execução, o OpenAPI oficial gerado pelo springdoc nem sempre descreve o que a API devolve. As correções abaixo ficam em [`scripts/correcoes-openapi.mjs`](scripts/correcoes-openapi.mjs) e são aplicadas sobre o original. Cada uma tem teste.

1. **Listas:** 27 endpoints `GET` devolvem um array, mas o OpenAPI declara um objeto único.
2. **Decimais como texto:** nos schemas `*Domain` e em `TributoTotalPedagioOutput`, os valores decimais são serializados como string (`"200.00"`), e não como número.
3. **`natureza`** também aceita `bem` e `servico`.
4. **`ItemOperacaoInput.ncm` e `nbs`** aceitam `null`.

Outras diferenças, documentadas mas sem correção no contrato:

- **`memoriaCalculo` em formato antigo:** os arquivos oficiais `saidas/Teste_Varios_Itens.json` e `entradas/xml/entrada.json` trazem `memoriaCalculo` dentro de `gCBS`, `gIBSUF` e `gIBSMun`. A API 1.7.3 e o OpenAPI usam `IBSCBS.memoriaCalculo` (objeto) e `IS.memoriaCalculo` (texto). O teste de regressão oficial ignora esse campo. A checagem de tipos dos exemplos remove só esse campo antigo, e a comparação com a calculadora em execução também o ignora.
- **Exemplos da documentação** (`docs/exemplos.md`) usam `"..."` para abreviar trechos. A checagem de tipos remove essas chaves.
- **Corpo de erro:** a API devolve também o campo `type` do RFC 9457, que não aparece nos exemplos da documentação.
- **Alíquotas de referência em 2027:** a documentação oficial diz que, a partir de 2027, a consulta de alíquota de referência retorna 404. No pacote offline 1.7.3 / V0074, `aliquota-uniao` com data de 2027 respondeu 200. Este projeto não usa nem reproduz esses valores. Siga a documentação oficial e a lei.
- **Testes oficiais `Teste_000001_*`:** chamam o serviço Java diretamente, não a API HTTP. Por isso os números desses testes não são reproduzíveis por HTTP, e algumas dessas entradas recebem 422 em `POST /regime-geral` (o teste de integração registra o status real de cada entrada).

## Testes

Todos os resultados abaixo são de execuções reais, com Node 26 no Windows.

| Comando | O que faz | Resultado |
| --- | --- | --- |
| `npm run typecheck` | `tsc --noEmit`. Os 51 exemplos oficiais de entrada e saída são checados contra os tipos com `satisfies` | ok, 51 exemplos |
| `npm test` | vitest, testes unitários: servidor simulado que **reproduz byte a byte** os pares requisição/resposta oficiais, cliente (timeout, novas tentativas, erros, headers), rotas das 53 operações, validação dos exemplos oficiais contra o OpenAPI (ajv), correções do contrato, CLI e script de download | **196/196** em 7 arquivos (num clone novo, antes do primeiro build: 195 + 1 ignorado, o teste que executa `dist/esm/cli.js`) |
| `npm run build && npm run smoke` | build ESM + CJS; `require()` e `import` do pacote e da CLI | ok |
| `npm run verificar` | typecheck + testes + build + smoke | ok |
| `npm run test:integracao` | contra a **calculadora oficial em execução** (`RTC_BASE_URL`, padrão `http://localhost:8080/api`) | **77/77** |

O teste de integração rodou contra a calculadora oficial **1.7.3-a286b4b3, base V0074** (ambiente `offline`, base de 2026-11-26) em duas situações: no pacote em uso durante o desenvolvimento e num pacote recém-baixado pelo `npm run calculadora:baixar`. Ele cobre:

- as saídas oficiais esperadas (compras governamentais, vários itens, documentação, base unificada, pedágio)
- a geração e validação de XML dos 7 tipos de documento
- os XMLs oficiais válidos
- a consulta de erros
- as consultas de alíquotas de 2026
- todas as entradas oficiais nas duas rotas de cálculo

As respostas de observabilidade também são validadas contra o OpenAPI corrigido.

Para repetir:

```bash
npm ci
npm run verificar
npm run calculadora:baixar && (cd calculadora-oficial && java -Dspring.profiles.active=offline -jar api-regime-geral.jar)
# em outro terminal, com a calculadora ligada:
npm run test:integracao
```

Há um workflow em `.github/workflows/tests.yml` (Node 22, 24 e 26) que **ainda não foi executado no GitHub Actions**. O vitest 5 exige Node 22.12 ou mais novo, então a suíte de testes não roda no Node 20, embora a biblioteca rode.

## Limitações

- Este cliente cobre só a calculadora do **regime regular**. O Simples Nacional e o gerador de DANFSe oficiais ficam de fora.
- Os tipos refletem a versão **1.7.3**. Versões novas da calculadora podem mudar o contrato. Use `rtc.versao()` e os headers de versão para conferir.
- A biblioteca não valida regras tributárias nem recalcula nada; quem faz isso é a calculadora oficial.
- O endpoint de download e o conteúdo do pacote são definidos pela Receita e podem mudar sem aviso.
- O `docker-compose.yml` não foi testado (veja acima).
- Vários resultados vêm com o aviso de **dados simulados**, porque as alíquotas ainda não estão definidas em lei.

## Licença e créditos

MIT. Veja [`LICENSE`](LICENSE) e [`NOTICE`](NOTICE).

A Calculadora de Tributos, o OpenAPI, os exemplos e a documentação oficiais são da **Receita Federal do Brasil**, publicados sob licença MIT no repositório [ReceitaFederal/calculadora-rtc-regime-regular](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular). O material oficial incluído aqui está listado em `NOTICE`, com a licença original preservada. A calculadora em si (o `.jar` e a base de dados) **não** é redistribuída por este projeto: cada pessoa a baixa da fonte oficial.
