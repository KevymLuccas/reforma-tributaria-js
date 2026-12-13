export { CalculadoraRTC, URL_PADRAO } from './cliente.js';
export type {
  InfoResposta,
  OpcoesCliente,
  OpcoesRepeticao,
  OpcoesRequisicao,
  ParametrosRequisicao,
  RespostaRTC,
} from './cliente.js';
export { ErroHttpRTC, ErroRTC, ErroRedeRTC, ErroRespostaInvalidaRTC, ErroTempoEsgotadoRTC } from './erros.js';
export type { DadosErroHttp } from './erros.js';
export {
  AVISOS_DADOS_SIMULADOS,
  HEADER_AVISO_DADOS_SIMULADOS,
  HEADER_VERSAO_APP,
  HEADER_VERSAO_DB,
  interpretarAvisoDadosSimulados,
} from './avisos.js';
export type { AvisoDadosSimulados, CodigoAvisoDadosSimulados } from './avisos.js';
export { OPERACOES } from './operacoes.js';
export type { DescricaoOperacao, MetodoHttp } from './operacoes.js';
export { VERSAO_CALCULADORA_TESTADA, VERSAO_PACOTE } from './versao.js';
export type * from './tipos.js';
