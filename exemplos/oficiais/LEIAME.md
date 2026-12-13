# Exemplos oficiais da Receita Federal

Os arquivos desta pasta (exceto este `LEIAME.md`) foram **copiados byte a byte** do repositório oficial da Receita Federal do Brasil:

- Repositório: <https://github.com/ReceitaFederal/calculadora-rtc-regime-regular>
- Tag: `1.7.3`
- Commit: `354241487cc78173aa4836084b4a29c4da29d353`
- Licença: MIT, Copyright (c) 2026 Receita Federal do Brasil (ver [`LICENSE-RECEITA-FEDERAL`](LICENSE-RECEITA-FEDERAL))

O `.gitattributes` do projeto marca a pasta como `-text`, para o git não converter fins de linha e as cópias continuarem idênticas às originais.

| Pasta aqui | Origem no repositório oficial | Usado pelos testes oficiais |
| --- | --- | --- |
| `entradas/calculoscorretos/` | `src/test/resources/entradas/calculoscorretos/` | `Teste_000001_*`, `Teste_totais_1`, `MemoriaCalculoTest`, `CompraGov*Test`, `Observabilidade*Test`, `TesteRegressaoVariosItens*` |
| `entradas/pedagio/` | `src/test/resources/entradas/pedagio/` | `PedagioControllerTest`, `PedagioServiceTest` |
| `entradas/xml/` | `src/test/resources/entradas/xml/` | `XmlControllerGeracaoTest`, `XmlServiceGeracaoTest` |
| `saidas/` | `src/test/resources/saidas/` | `TesteRegressaoVariosItens`, `TesteRegressaoVariosItensComObservabilidade` (gabarito) |
| `xml/` | `src/test/resources/xml/` (somente `*/valido/**`) | `XmlServiceValidacaoTest`, `XmlUtilTest` |
| `docs/exemplos.md` | `docs/exemplos.md` | documentação oficial |

Neste projeto, esses arquivos são usados para:

- reproduzir os pares requisição/resposta oficiais num servidor simulado, byte a byte (`test/unit/replay-oficial.test.ts`);
- validar cada exemplo contra o OpenAPI oficial e contra os tipos TypeScript (`test/unit/esquemas.test.ts` e `npm run typecheck`);
- comparar as respostas da calculadora oficial rodando com os resultados esperados oficiais (`test/integracao/`).
