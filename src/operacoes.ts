import type { NomeOperacao } from './tipos.js';

export type MetodoHttp = 'GET' | 'POST';

export interface DescricaoOperacao {
  metodo: MetodoHttp;
  /** Caminho relativo à URL base (que já inclui /api). */
  caminho: string;
  /** Content-Type do corpo, quando houver. */
  tipoCorpo?: 'application/json' | 'application/xml';
}

/**
 * Tabela de TODAS as operações do OpenAPI oficial (indexada pelo operationId).
 * Um teste garante que ela é idêntica ao OpenAPI oficial.
 */
export const OPERACOES = {
  // Calculadora
  calcularTributos: { metodo: 'POST', caminho: '/calculadora/regime-geral', tipoCorpo: 'application/json' },
  calcularTributosObservabilidade: {
    metodo: 'POST',
    caminho: '/calculadora/observabilidade/regime-geral',
    tipoCorpo: 'application/json',
  },
  buscarErro: { metodo: 'GET', caminho: '/calculadora/observabilidade/erros' },
  calcularTributo: { metodo: 'POST', caminho: '/calculadora/pedagio', tipoCorpo: 'application/json' },
  generate: { metodo: 'POST', caminho: '/calculadora/xml/generate', tipoCorpo: 'application/json' },
  getDocumentosGeracao: { metodo: 'GET', caminho: '/calculadora/xml/generate' },
  validate: { metodo: 'POST', caminho: '/calculadora/xml/validate', tipoCorpo: 'application/xml' },
  getDocumentosValidacao: { metodo: 'GET', caminho: '/calculadora/xml/validate' },

  // Base de cálculo
  calcularBaseUnificada: {
    metodo: 'POST',
    caminho: '/calculadora/base-calculo/base-calculo-unificada',
    tipoCorpo: 'application/json',
  },
  calcularBaseUnificadaNfse: {
    metodo: 'POST',
    caminho: '/calculadora/base-calculo/base-calculo-unificada-nfse',
    tipoCorpo: 'application/json',
  },
  calcularCibs: { metodo: 'POST', caminho: '/calculadora/base-calculo/cbs-ibs-mercadorias', tipoCorpo: 'application/json' },
  calcularISMercadorias: {
    metodo: 'POST',
    caminho: '/calculadora/base-calculo/is-mercadorias',
    tipoCorpo: 'application/json',
  },

  // NFS-e
  calcularBaseCalculo: { metodo: 'POST', caminho: '/calculadora/nfse/base-calculo', tipoCorpo: 'application/json' },
  validarIndicadorOperacao: {
    metodo: 'POST',
    caminho: '/calculadora/nfse/indicador-operacao/validate',
    tipoCorpo: 'application/json',
  },
  consultarLocalOperacao: { metodo: 'GET', caminho: '/calculadora/nfse/local-operacao' },
  consultarIndicadoresOperacao: { metodo: 'GET', caminho: '/calculadora/nfse/indicador-operacao' },
  consultarLocaisFornecimento: { metodo: 'GET', caminho: '/calculadora/nfse/locais-fornecimento' },
  consultarLocaisIncidencia: { metodo: 'GET', caminho: '/calculadora/nfse/locais-incidencia' },
  consultarSituacoesClassificacoesPorNbs: {
    metodo: 'GET',
    caminho: '/calculadora/nfse/situacoes-classificacoes-tributarias',
  },

  // Dados abertos
  consultarVersao: { metodo: 'GET', caminho: '/calculadora/dados-abertos/versao' },
  consultarUfs: { metodo: 'GET', caminho: '/calculadora/dados-abertos/ufs' },
  consultarMunicipiosPorSiglaUf: { metodo: 'GET', caminho: '/calculadora/dados-abertos/ufs/municipios' },
  consultarCstsComClassificacoesCbsIbs: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/situacoes-tributarias/cbs-ibs',
  },
  consultarCstsComClassificacoesIs: { metodo: 'GET', caminho: '/calculadora/dados-abertos/situacoes-tributarias/is' },
  consultarSituacoesTributariasImpostoSeletivo: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/situacoes-tributarias/imposto-seletivo',
  },
  consultarClassificacoesTributariasPorIdSituacaoTributaria: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/{idSituacaoTributaria}',
  },
  consultarClassificacoesTributariasCbsIbs: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs',
  },
  listarPorCstCbsIbs: { metodo: 'GET', caminho: '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{cst}' },
  consultarClassificacaoTributariaCbsIbsPorCodigo: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{cClassTrib}',
  },
  consultarValidadeDfeClassificacaoTributaria: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{siglaDfe}/{cClassTrib}',
  },
  consultarClassificacoesTributariasCbsIbsPorAtores: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/por-atores',
  },
  consultarClassificacoesTributariasImpostoSeletivo: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo',
  },
  listarPorCstImpostoSeletivo: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo/{cst}',
  },
  consultarClassificacaoTributariaIsPorCodigo: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/is/class-trib/{cClassTrib}',
  },
  listarClassificacoesTributariasPorNbs: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/classificacoes-tributarias/nbs',
  },
  validarNbsAplicavel: { metodo: 'GET', caminho: '/calculadora/dados-abertos/classificacoes-tributarias/nbs-aplicavel' },
  validarNcmAplicavel: { metodo: 'GET', caminho: '/calculadora/dados-abertos/classificacoes-tributarias/ncm-aplicavel' },
  consultarNcm: { metodo: 'GET', caminho: '/calculadora/dados-abertos/ncm' },
  consultarNcmsVigentes: { metodo: 'GET', caminho: '/calculadora/dados-abertos/ncm/vigentes' },
  consultarNbs: { metodo: 'GET', caminho: '/calculadora/dados-abertos/nbs' },
  listarNbs: { metodo: 'GET', caminho: '/calculadora/dados-abertos/nbs/lista' },
  listarNbsAplicaveisPorClassificacao: { metodo: 'GET', caminho: '/calculadora/dados-abertos/nbs-aplicaveis' },
  consultarFundamentacoesLegais: { metodo: 'GET', caminho: '/calculadora/dados-abertos/fundamentacoes-legais' },
  consultarAliquotaUniao: { metodo: 'GET', caminho: '/calculadora/dados-abertos/aliquota-uniao' },
  consultarAliquotaUf: { metodo: 'GET', caminho: '/calculadora/dados-abertos/aliquota-uf' },
  consultarAliquotaMunicipio: { metodo: 'GET', caminho: '/calculadora/dados-abertos/aliquota-municipio' },
  consultarTiposDfeAgrupados: { metodo: 'GET', caminho: '/calculadora/dados-abertos/dfe/grupos' },
  consultarAtoresAgrupados: { metodo: 'GET', caminho: '/calculadora/dados-abertos/ator/grupos' },
  consultarRedutoresCompraGovernamental: {
    metodo: 'GET',
    caminho: '/calculadora/dados-abertos/redutores-compra-governamental',
  },
  consultarTransferenciasCBS: { metodo: 'GET', caminho: '/calculadora/dados-abertos/transferencias-cbs' },
  consultarTransferenciasIBS: { metodo: 'GET', caminho: '/calculadora/dados-abertos/transferencias-ibs' },
  consultarNomenclatura: { metodo: 'GET', caminho: '/calculadora/dados-abertos/nomenclatura/{siglaDfe}/{cClassTrib}' },

  // Somente na versão offline (pacote para download)
  getVersaoStatus: { metodo: 'GET', caminho: '/versao/status' },
} as const satisfies Record<NomeOperacao, DescricaoOperacao>;
