// Correções documentadas aplicadas SOBRE o OpenAPI oficial (que fica intocado em
// openapi/calculadora-rtc-regime-regular.json) para que os tipos reflitam o que a
// calculadora oficial realmente envia e aceita. Cada correção foi confirmada no
// código-fonte oficial e na calculadora oficial em execução. Ver README, seção
// "Divergências entre o OpenAPI oficial e a API".

/**
 * Endpoints GET cujo controller oficial devolve uma lista (`List<...>`), mas cujo
 * OpenAPI declara um único objeto (ou uma única string).
 */
export const ENDPOINTS_QUE_RETORNAM_LISTA = [
  '/calculadora/xml/generate',
  '/calculadora/xml/validate',
  '/calculadora/nfse/situacoes-classificacoes-tributarias',
  '/calculadora/nfse/locais-incidencia',
  '/calculadora/nfse/locais-fornecimento',
  '/calculadora/nfse/indicador-operacao',
  '/calculadora/dados-abertos/ufs',
  '/calculadora/dados-abertos/ufs/municipios',
  '/calculadora/dados-abertos/transferencias-ibs',
  '/calculadora/dados-abertos/transferencias-cbs',
  '/calculadora/dados-abertos/situacoes-tributarias/is',
  '/calculadora/dados-abertos/situacoes-tributarias/imposto-seletivo',
  '/calculadora/dados-abertos/situacoes-tributarias/cbs-ibs',
  '/calculadora/dados-abertos/redutores-compra-governamental',
  '/calculadora/dados-abertos/ncm/vigentes',
  '/calculadora/dados-abertos/nbs/lista',
  '/calculadora/dados-abertos/nbs-aplicaveis',
  '/calculadora/dados-abertos/fundamentacoes-legais',
  '/calculadora/dados-abertos/dfe/grupos',
  '/calculadora/dados-abertos/classificacoes-tributarias/{idSituacaoTributaria}',
  '/calculadora/dados-abertos/classificacoes-tributarias/nbs',
  '/calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo',
  '/calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo/{cst}',
  '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs',
  '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{cst}',
  '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/por-atores',
  '/calculadora/dados-abertos/ator/grupos',
];

/**
 * Schemas de saída cujos campos BigDecimal são serializados como TEXTO
 * (ex.: "200.00") pelos serializadores BigDecimalTDec* do código oficial,
 * embora o OpenAPI os declare como `number`.
 */
export function schemaTemDecimaisEmTexto(nome) {
  return nome.endsWith('Domain') || nome === 'TributoTotalPedagioOutput';
}

export const PADRAO_DECIMAL = '^-?\\d+(\\.\\d+)?$';

/** Campos de ItemOperacaoInput que os exemplos oficiais enviam como null. */
export const CAMPOS_ITEM_QUE_ACEITAM_NULL = ['ncm', 'nbs'];

/** Aplica as correções e devolve uma cópia do spec (o original não é alterado). */
export function aplicarCorrecoes(specOficial) {
  const spec = structuredClone(specOficial);

  // 1) Listas
  for (const caminho of ENDPOINTS_QUE_RETORNAM_LISTA) {
    const op = spec.paths?.[caminho]?.get;
    if (!op) throw new Error(`Correção desatualizada: GET ${caminho} não existe no OpenAPI`);
    const conteudo = op.responses?.['200']?.content?.['application/json'];
    if (!conteudo) throw new Error(`Correção desatualizada: GET ${caminho} sem resposta 200 JSON`);
    if (conteudo.schema?.type !== 'array') conteudo.schema = { type: 'array', items: conteudo.schema };
  }

  // 2) Decimais serializados como texto
  for (const [nome, schema] of Object.entries(spec.components.schemas)) {
    if (!schemaTemDecimaisEmTexto(nome)) continue;
    for (const prop of Object.values(schema.properties ?? {})) {
      if (prop.type === 'number') {
        prop.type = 'string';
        prop.pattern = PADRAO_DECIMAL;
        delete prop.example;
        prop.description = `${prop.description ?? ''} (decimal serializado como texto, ex.: "200.00")`.trim();
      }
    }
  }

  // 3) natureza da base unificada: a documentação oficial (docs/exemplos.md) usa
  //    "bem"/"servico" em minúsculas e a API aceita sem diferenciar maiúsculas.
  const natureza = spec.components.schemas.BaseCalculoUnificadaInput?.properties?.natureza;
  if (!natureza?.enum) throw new Error('Correção desatualizada: BaseCalculoUnificadaInput.natureza');
  for (const v of ['bem', 'servico']) if (!natureza.enum.includes(v)) natureza.enum.push(v);

  // 4) Os exemplos oficiais enviam "ncm": null / "nbs": null nos itens (ex.:
  //    varios_itens/Teste_Varios_Itens.json) e a API aceita; o OpenAPI declara
  //    apenas `string`.
  const item = spec.components.schemas.ItemOperacaoInput?.properties;
  for (const campo of CAMPOS_ITEM_QUE_ACEITAM_NULL) {
    const prop = item?.[campo];
    if (prop?.type !== 'string') throw new Error(`Correção desatualizada: ItemOperacaoInput.${campo}`);
    prop.type = ['string', 'null'];
  }

  return spec;
}
