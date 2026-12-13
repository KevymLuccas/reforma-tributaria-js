/**
 * Valores do header `x-warning-dados-simulados`, conforme o OpenAPI oficial e o
 * enum TipoWarningDadosSimulados do código-fonte oficial.
 */
export const AVISOS_DADOS_SIMULADOS = {
  1: {
    nome: 'CASO_GERAL',
    descricao: 'alíquotas da CBS e do IBS ainda não definidas em lei',
  },
  2: {
    nome: 'CASO_COMPRAS_GOVERNAMENTAIS',
    descricao: 'alíquotas da CBS e do IBS e redutor em Compras Governamentais ainda não definidos em lei',
  },
  3: {
    nome: 'CASO_IMPOSTO_SELETIVO',
    descricao: 'alíquotas da CBS e do IBS, alíquotas e Classificações Tributárias do IS ainda não definidos em lei',
  },
  4: {
    nome: 'CASO_COMPRAS_GOVERNAMENTAIS_IS',
    descricao:
      'alíquotas da CBS e do IBS, redutor em Compras Governamentais fictícios, alíquotas e Classificações Tributárias do IS ainda não definidos em lei',
  },
  5: {
    nome: 'CASO_ALIQUOTAS_FICTICIAS',
    descricao: 'para o cClassTrib informado a alíquota ainda não foi definida em lei',
  },
  6: {
    nome: 'CASO_CALCULOS_SIMULADOS',
    descricao:
      'alíquotas da CBS, do IBS e do IS informadas pelo usuário e redutor em Compras Governamentais não definido',
  },
} as const;

export type CodigoAvisoDadosSimulados = keyof typeof AVISOS_DADOS_SIMULADOS;

export interface AvisoDadosSimulados {
  codigo: number;
  nome: string;
  descricao: string;
}

export const HEADER_AVISO_DADOS_SIMULADOS = 'x-warning-dados-simulados';
export const HEADER_VERSAO_APP = 'x-calc-app-version';
export const HEADER_VERSAO_DB = 'x-calc-db-version';

/** Interpreta o valor do header `x-warning-dados-simulados` (ou devolve undefined). */
export function interpretarAvisoDadosSimulados(valor: string | null | undefined): AvisoDadosSimulados | undefined {
  if (valor == null || valor.trim() === '') return undefined;
  const codigo = Number(valor.trim());
  const conhecido = AVISOS_DADOS_SIMULADOS[codigo as CodigoAvisoDadosSimulados];
  if (conhecido) return { codigo, nome: conhecido.nome, descricao: conhecido.descricao };
  return { codigo, nome: 'DESCONHECIDO', descricao: `código não documentado: ${valor.trim()}` };
}
