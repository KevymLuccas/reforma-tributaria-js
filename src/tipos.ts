/**
 * Tipos públicos, derivados do OpenAPI oficial da calculadora (ver
 * src/gerado/openapi.ts e scripts/correcoes-openapi.mjs).
 */
import type { components, operations } from './gerado/openapi.js';

export type { components, operations, paths } from './gerado/openapi.js';

type S = components['schemas'];

/** Nome (operationId do OpenAPI oficial) de cada operação da calculadora. */
export type NomeOperacao = keyof operations;

type ValoresDe<T> = T[keyof T];

/** Tipo do corpo da resposta 200 de uma operação. */
export type RespostaDe<K extends NomeOperacao> = operations[K] extends {
  responses: { 200: { content: infer C } };
}
  ? ValoresDe<C>
  : never;

/** Tipo do corpo da requisição de uma operação (never se não houver corpo). */
export type CorpoDe<K extends NomeOperacao> = operations[K] extends {
  requestBody: { content: infer C };
}
  ? ValoresDe<C>
  : operations[K] extends { requestBody?: { content: infer C } }
    ? ValoresDe<C>
    : never;

/** Parâmetros de query de uma operação. */
export type QueryDe<K extends NomeOperacao> = NonNullable<operations[K]['parameters']['query']>;

/** Parâmetros de caminho de uma operação. */
export type CaminhoDe<K extends NomeOperacao> = NonNullable<operations[K]['parameters']['path']>;

/**
 * Corpo já serializado, enviado exatamente como está (byte a byte). Útil para
 * repassar um arquivo JSON/XML sem reprocessá-lo.
 */
export type CorpoBruto = string | Uint8Array | ArrayBuffer;

// ---------------------------------------------------------------------------
// Cálculo
// ---------------------------------------------------------------------------
export type OperacaoInput = S['OperacaoInput'];
export type ItemOperacaoInput = S['ItemOperacaoInput'];
export type AliquotasNominaisInput = S['AliquotasNominaisInput'];
export type CompraGovernamentalInput = S['CompraGovernamentalInput'];
export type ImpostoSeletivoInput = S['ImpostoSeletivoInput'];
export type TributacaoRegularInput = S['TributacaoRegularInput'];
export type ComponentesBaseCalculoInput = S['ComponentesBaseCalculoInput'];

/** ROC (Resultado da Operação de Consumo). Valores decimais chegam como texto, ex.: "200.00". */
export type ROCDomain = S['ROCDomain'];
export type ObjetoDomain = S['ObjetoDomain'];
export type TributosDomain = S['TributosDomain'];
export type ValoresTotaisDomain = S['ValoresTotaisDomain'];
export type ObservabilidadeROCDomain = S['ObservabilidadeROCDomain'];
export type ObservabilidadeItemDomain = S['ObservabilidadeItemDomain'];
export type EstadoItem = NonNullable<ObservabilidadeItemDomain['estadoItem']>;
export type ErroDetalhe = S['ErroDetalhe'];
export type ErroDescricao = S['ErroDescricao'];

export type PedagioInput = S['PedagioInput'];
export type PedagioOutput = S['PedagioOutput'];

// ---------------------------------------------------------------------------
// Base de cálculo
// ---------------------------------------------------------------------------
export type BaseCalculoUnificadaInput = S['BaseCalculoUnificadaInput'];
export type BaseCalculoUnificadaOutput = S['BaseCalculoUnificadaOutput'];
export type BaseCalculoUnificadaNfseInput = S['BaseCalculoUnificadaNfseInput'];
export type BaseCalculoUnificadaNfseOutput = S['BaseCalculoUnificadaNfseOutput'];
export type BaseCalculoCibsInput = S['BaseCalculoCibsInput'];
export type BaseCalculoCibsModel = S['BaseCalculoCibsModel'];
export type BaseCalculoISMercadoriasInput = S['BaseCalculoISMercadoriasInput'];
export type BaseCalculoISMercadoriasModel = S['BaseCalculoISMercadoriasModel'];

// ---------------------------------------------------------------------------
// NFS-e
// ---------------------------------------------------------------------------
export type NfseBaseCalculoInput = S['NfseBaseCalculoInput'];
export type NfseBaseCalculoOutput = S['NfseBaseCalculoOutput'];
export type NfseValidacaoIndicadorOperacaoInput = S['NfseValidacaoIndicadorOperacaoInput'];
export type NfseValidacaoIndicadorOperacaoOutput = S['NfseValidacaoIndicadorOperacaoOutput'];

// ---------------------------------------------------------------------------
// XML
// ---------------------------------------------------------------------------
export type TipoDocumentoDTO = S['TipoDocumentoDTO'];
export type TipoXmlGeracao = QueryDe<'generate'>['tipo'];
export type TipoXmlValidacao = QueryDe<'validate'>['tipo'];
export type SubtipoXml = QueryDe<'validate'>['subtipo'];

// ---------------------------------------------------------------------------
// Versão e erros
// ---------------------------------------------------------------------------
export type VersaoOutput = S['VersaoOutput'];
export type VersaoOfflineOutput = S['VersaoOfflineOutput'];
/** Corpo de erro RFC 9457 devolvido pela calculadora (application/problem+json). */
export type ProblemDetail = S['ProblemDetail'] & { timestamp?: string };

/** Acesso a qualquer schema do OpenAPI oficial pelo nome. */
export type Schema<N extends keyof S> = S[N];
