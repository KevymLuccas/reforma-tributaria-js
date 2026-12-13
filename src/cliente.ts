import {
  HEADER_AVISO_DADOS_SIMULADOS,
  HEADER_VERSAO_APP,
  HEADER_VERSAO_DB,
  interpretarAvisoDadosSimulados,
  type AvisoDadosSimulados,
} from './avisos.js';
import { ErroHttpRTC, ErroRTC, ErroRedeRTC, ErroRespostaInvalidaRTC, ErroTempoEsgotadoRTC } from './erros.js';
import { OPERACOES } from './operacoes.js';
import type {
  BaseCalculoCibsInput,
  BaseCalculoCibsModel,
  BaseCalculoISMercadoriasInput,
  BaseCalculoISMercadoriasModel,
  BaseCalculoUnificadaInput,
  BaseCalculoUnificadaNfseInput,
  BaseCalculoUnificadaNfseOutput,
  BaseCalculoUnificadaOutput,
  CorpoBruto,
  ErroDescricao,
  NfseBaseCalculoInput,
  NfseBaseCalculoOutput,
  NfseValidacaoIndicadorOperacaoInput,
  NfseValidacaoIndicadorOperacaoOutput,
  NomeOperacao,
  ObservabilidadeROCDomain,
  OperacaoInput,
  PedagioInput,
  PedagioOutput,
  ProblemDetail,
  QueryDe,
  RespostaDe,
  ROCDomain,
  SubtipoXml,
  TipoDocumentoDTO,
  TipoXmlGeracao,
  TipoXmlValidacao,
  VersaoOfflineOutput,
  VersaoOutput,
} from './tipos.js';
import { VERSAO_PACOTE } from './versao.js';

export const URL_PADRAO = 'http://localhost:8080/api';

export interface OpcoesRepeticao {
  /** Quantas novas tentativas após a primeira falha (padrão 2). */
  tentativas?: number;
  /** Espera antes da 1ª nova tentativa, em ms (padrão 250). */
  atrasoInicialMs?: number;
  /** Multiplicador da espera a cada nova tentativa (padrão 2). */
  fator?: number;
  /** Espera máxima entre tentativas, em ms (padrão 5000). */
  atrasoMaximoMs?: number;
  /** Status HTTP que disparam nova tentativa (padrão [502, 503, 504]). */
  status?: readonly number[];
  /** Repetir em falha de rede, ex.: conexão recusada (padrão true). */
  emFalhaDeRede?: boolean;
  /** Repetir quando o tempo esgotar (padrão false). */
  emTempoEsgotado?: boolean;
}

export interface InfoResposta {
  operacao: NomeOperacao;
  metodo: string;
  url: string;
  status: number;
  headers: Headers;
  /** Número da tentativa (1 = primeira). */
  tentativa: number;
}

export interface OpcoesCliente {
  /** URL base da API, incluindo /api (padrão http://localhost:8080/api). */
  baseUrl?: string;
  /** Tempo máximo por tentativa, em ms (padrão 30000). 0 desativa. */
  timeoutMs?: number;
  /** Política de novas tentativas. `false` desativa. */
  repetir?: OpcoesRepeticao | false;
  /** Headers extras enviados em todas as requisições. */
  headers?: Record<string, string>;
  /** Implementação de fetch (padrão: globalThis.fetch). */
  fetch?: typeof globalThis.fetch;
  /** Chamado a cada resposta HTTP recebida (inclusive de erro). */
  aoReceberResposta?: (info: InfoResposta) => void;
}

export interface OpcoesRequisicao {
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

export interface ParametrosRequisicao {
  query?: object;
  caminho?: Record<string, string | number>;
  corpo?: unknown;
}

export interface RespostaRTC<T> {
  dados: T;
  status: number;
  url: string;
  headers: Headers;
  /** Header x-calc-app-version. */
  versaoApp?: string;
  /** Header x-calc-db-version. */
  versaoDb?: string;
  /** Header x-warning-dados-simulados, interpretado. */
  avisoDadosSimulados?: AvisoDadosSimulados;
}

const REPETICAO_PADRAO: Required<OpcoesRepeticao> = {
  tentativas: 2,
  atrasoInicialMs: 250,
  fator: 2,
  atrasoMaximoMs: 5000,
  status: [502, 503, 504],
  emFalhaDeRede: true,
  emTempoEsgotado: false,
};

/**
 * Cliente tipado (não oficial) da Calculadora de Tributos da Reforma Tributária
 * do Consumo (CBS, IBS e IS), da Receita Federal. Um método por endpoint do
 * OpenAPI oficial.
 *
 * @example
 * const rtc = new CalculadoraRTC({ baseUrl: 'http://localhost:8080/api' });
 * const roc = await rtc.calcularRegimeGeral(operacao);
 */
export class CalculadoraRTC {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  private readonly repeticao: Required<OpcoesRepeticao> | false;
  private readonly headersExtras: Record<string, string>;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly aoReceberResposta: ((info: InfoResposta) => void) | undefined;

  constructor(opcoes: OpcoesCliente = {}) {
    this.baseUrl = (opcoes.baseUrl ?? URL_PADRAO).replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(this.baseUrl)) {
      throw new ErroRTC(`baseUrl inválida: "${this.baseUrl}" (use http:// ou https://)`);
    }
    this.timeoutMs = opcoes.timeoutMs ?? 30_000;
    this.repeticao = opcoes.repetir === false ? false : { ...REPETICAO_PADRAO, ...(opcoes.repetir ?? {}) };
    this.headersExtras = { ...(opcoes.headers ?? {}) };
    const f = opcoes.fetch ?? globalThis.fetch;
    if (typeof f !== 'function') {
      throw new ErroRTC('fetch não disponível: use Node.js 18.17+ ou passe a opção "fetch".');
    }
    this.fetchImpl = f;
    this.aoReceberResposta = opcoes.aoReceberResposta;
  }

  // =========================================================================
  // Requisição genérica
  // =========================================================================

  /**
   * Executa qualquer operação do OpenAPI oficial pelo operationId e devolve os
   * dados junto com status e headers (versões e aviso de dados simulados).
   */
  async requisitar<K extends NomeOperacao>(
    operacao: K,
    parametros: ParametrosRequisicao = {},
    opcoes: OpcoesRequisicao = {},
  ): Promise<RespostaRTC<RespostaDe<K>>> {
    const desc = OPERACOES[operacao] as { metodo: string; caminho: string; tipoCorpo?: string };
    if (!desc) throw new ErroRTC(`Operação desconhecida: ${String(operacao)}`);
    const url = this.montarUrl(desc.caminho, parametros);
    const headers: Record<string, string> = {
      accept: 'application/json, application/problem+json, application/xml;q=0.9, */*;q=0.8',
      'user-agent': `reforma-tributaria-js/${VERSAO_PACOTE}`,
      ...this.headersExtras,
      ...(opcoes.headers ?? {}),
    };
    let corpo: string | Uint8Array | ArrayBuffer | undefined;
    if (desc.tipoCorpo) {
      if (parametros.corpo === undefined) throw new ErroRTC(`${operacao}: corpo da requisição é obrigatório`);
      corpo = serializarCorpo(parametros.corpo);
      if (!Object.keys(headers).some((h) => h.toLowerCase() === 'content-type')) {
        headers['content-type'] = desc.tipoCorpo === 'application/xml' ? 'application/xml' : 'application/json';
      }
    }

    const rep = this.repeticao;
    const maxTentativas = rep ? Math.max(0, rep.tentativas) + 1 : 1;
    for (let tentativa = 1; ; tentativa++) {
      try {
        return (await this.executarUmaVez(operacao, desc.metodo, url, headers, corpo, opcoes, tentativa)) as RespostaRTC<
          RespostaDe<K>
        >;
      } catch (erro) {
        if (!rep || tentativa >= maxTentativas || opcoes.signal?.aborted) throw erro;
        let espera = Math.min(rep.atrasoMaximoMs, rep.atrasoInicialMs * rep.fator ** (tentativa - 1));
        if (erro instanceof ErroHttpRTC && rep.status.includes(erro.status)) {
          const retryAfter = Number(erro.headers.get('retry-after'));
          if (Number.isFinite(retryAfter) && retryAfter >= 0) espera = Math.min(rep.atrasoMaximoMs, retryAfter * 1000);
        } else if (erro instanceof ErroRedeRTC && rep.emFalhaDeRede) {
          // repetir
        } else if (erro instanceof ErroTempoEsgotadoRTC && rep.emTempoEsgotado) {
          // repetir
        } else {
          throw erro;
        }
        await esperar(espera, opcoes.signal);
      }
    }
  }

  private montarUrl(caminho: string, p: ParametrosRequisicao): string {
    const caminhoFinal = caminho.replace(/\{(\w+)\}/g, (_, nome: string) => {
      const v = p.caminho?.[nome];
      if (v === undefined || v === null || v === '') throw new ErroRTC(`Parâmetro de caminho obrigatório: ${nome}`);
      return encodeURIComponent(String(v));
    });
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries((p.query ?? {}) as Record<string, unknown>)) {
      if (v === undefined || v === null) continue;
      qs.append(k, String(v));
    }
    const s = qs.toString();
    return `${this.baseUrl}${caminhoFinal}${s ? `?${s}` : ''}`;
  }

  private async executarUmaVez(
    operacao: NomeOperacao,
    metodo: string,
    url: string,
    headers: Record<string, string>,
    corpo: string | Uint8Array | ArrayBuffer | undefined,
    opcoes: OpcoesRequisicao,
    tentativa: number,
  ): Promise<RespostaRTC<unknown>> {
    const timeoutMs = opcoes.timeoutMs ?? this.timeoutMs;
    const controle = new AbortController();
    let estourou = false;
    const temporizador =
      timeoutMs > 0
        ? setTimeout(() => {
            estourou = true;
            controle.abort();
          }, timeoutMs)
        : undefined;
    const externo = opcoes.signal;
    if (externo?.aborted) throw new ErroRTC(`${metodo} ${url} -> cancelada`, { cause: externo.reason });
    const aoCancelar = () => controle.abort(externo?.reason);
    externo?.addEventListener('abort', aoCancelar, { once: true });

    let resp: Response;
    let bytes: Uint8Array;
    try {
      const init: RequestInit = { method: metodo, headers, signal: controle.signal };
      if (corpo !== undefined) init.body = corpo as BodyInit;
      resp = await this.fetchImpl(url, init);
      bytes = new Uint8Array(await resp.arrayBuffer());
    } catch (erro) {
      if (estourou) throw new ErroTempoEsgotadoRTC(metodo, url, timeoutMs);
      if (externo?.aborted) throw new ErroRTC(`${metodo} ${url} -> cancelada`, { cause: externo.reason });
      throw new ErroRedeRTC(metodo, url, erro);
    } finally {
      if (temporizador) clearTimeout(temporizador);
      externo?.removeEventListener('abort', aoCancelar);
    }

    this.aoReceberResposta?.({ operacao, metodo, url, status: resp.status, headers: resp.headers, tentativa });

    const texto = new TextDecoder('utf-8').decode(bytes);
    const tipo = (resp.headers.get('content-type') ?? '').toLowerCase();

    if (!resp.ok) {
      let problema: ProblemDetail | undefined;
      if (tipo.includes('json') && texto.trim() !== '') {
        try {
          problema = JSON.parse(texto) as ProblemDetail;
        } catch {
          problema = undefined;
        }
      }
      throw new ErroHttpRTC({
        status: resp.status,
        metodo,
        url,
        corpo: texto,
        headers: resp.headers,
        ...(problema ? { problema } : {}),
      });
    }

    let dados: unknown;
    if (texto.trim() === '') {
      dados = undefined;
    } else if (tipo.includes('json') || (!tipo.includes('xml') && !tipo.startsWith('text/'))) {
      try {
        dados = JSON.parse(texto);
      } catch (erro) {
        if (tipo.includes('json')) throw new ErroRespostaInvalidaRTC(metodo, url, texto, erro);
        dados = texto;
      }
    } else {
      dados = texto;
    }

    const resposta: RespostaRTC<unknown> = { dados, status: resp.status, url, headers: resp.headers };
    const versaoApp = resp.headers.get(HEADER_VERSAO_APP);
    const versaoDb = resp.headers.get(HEADER_VERSAO_DB);
    const aviso = interpretarAvisoDadosSimulados(resp.headers.get(HEADER_AVISO_DADOS_SIMULADOS));
    if (versaoApp) resposta.versaoApp = versaoApp;
    if (versaoDb) resposta.versaoDb = versaoDb;
    if (aviso) resposta.avisoDadosSimulados = aviso;
    return resposta;
  }

  private async dados<K extends NomeOperacao>(
    operacao: K,
    parametros: ParametrosRequisicao,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<K>> {
    return (await this.requisitar(operacao, parametros, opcoes)).dados;
  }

  // =========================================================================
  // Cálculo de tributos
  // =========================================================================

  /** POST /calculadora/regime-geral — calcula CBS, IBS e IS e devolve o ROC. */
  calcularRegimeGeral(operacao: OperacaoInput | CorpoBruto, opcoes?: OpcoesRequisicao): Promise<ROCDomain> {
    return this.dados('calcularTributos', { corpo: operacao }, opcoes);
  }

  /**
   * POST /calculadora/observabilidade/regime-geral — como o regime geral, mas
   * responde 200 mesmo com itens em erro e informa o `estadoItem` de cada item.
   */
  calcularRegimeGeralComObservabilidade(
    operacao: OperacaoInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<ObservabilidadeROCDomain> {
    return this.dados('calcularTributosObservabilidade', { corpo: operacao }, opcoes);
  }

  /** GET /calculadora/observabilidade/erros — descrição de um código de erro (ex.: "REG-011"). */
  consultarErro(codigo: string, opcoes?: OpcoesRequisicao): Promise<ErroDescricao> {
    return this.dados('buscarErro', { query: { codigo } }, opcoes);
  }

  /** POST /calculadora/pedagio — cálculo de CBS/IBS de pedágio por trechos. */
  calcularPedagio(entrada: PedagioInput | CorpoBruto, opcoes?: OpcoesRequisicao): Promise<PedagioOutput> {
    return this.dados('calcularTributo', { corpo: entrada }, opcoes);
  }

  // =========================================================================
  // XML
  // =========================================================================

  /** POST /calculadora/xml/generate — gera o XML do grupo de tributação a partir do ROC. */
  gerarXml(roc: ROCDomain | CorpoBruto, tipo: TipoXmlGeracao, opcoes?: OpcoesRequisicao): Promise<string> {
    return this.dados('generate', { corpo: roc, query: { tipo } }, opcoes);
  }

  /** GET /calculadora/xml/generate — tipos de documento aceitos na geração de XML. */
  listarTiposXmlGeracao(opcoes?: OpcoesRequisicao): Promise<TipoDocumentoDTO[]> {
    return this.dados('getDocumentosGeracao', {}, opcoes);
  }

  /**
   * POST /calculadora/xml/validate — valida um XML. Devolve `true` quando válido;
   * quando inválido a calculadora responde HTTP 422 (lançado como ErroHttpRTC).
   */
  validarXml(
    xml: string | Uint8Array | ArrayBuffer,
    parametros: { tipo: TipoXmlValidacao; subtipo: SubtipoXml },
    opcoes?: OpcoesRequisicao,
  ): Promise<boolean> {
    return this.dados('validate', { corpo: xml, query: parametros }, opcoes);
  }

  /** GET /calculadora/xml/validate — tipos de documento aceitos na validação de XML. */
  listarTiposXmlValidacao(opcoes?: OpcoesRequisicao): Promise<TipoDocumentoDTO[]> {
    return this.dados('getDocumentosValidacao', {}, opcoes);
  }

  // =========================================================================
  // Base de cálculo
  // =========================================================================

  /** POST /calculadora/base-calculo/base-calculo-unificada — bases RG, IS e SN (NF-e/NFC-e). */
  calcularBaseCalculoUnificada(
    entrada: BaseCalculoUnificadaInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<BaseCalculoUnificadaOutput> {
    return this.dados('calcularBaseUnificada', { corpo: entrada }, opcoes);
  }

  /** POST /calculadora/base-calculo/base-calculo-unificada-nfse — [EXPERIMENTAL no oficial] base unificada NFS-e. */
  calcularBaseCalculoUnificadaNfse(
    entrada: BaseCalculoUnificadaNfseInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<BaseCalculoUnificadaNfseOutput> {
    return this.dados('calcularBaseUnificadaNfse', { corpo: entrada }, opcoes);
  }

  /** POST /calculadora/base-calculo/cbs-ibs-mercadorias — base de cálculo de CBS/IBS de mercadorias. */
  calcularBaseCalculoCbsIbsMercadorias(
    entrada: BaseCalculoCibsInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<BaseCalculoCibsModel> {
    return this.dados('calcularCibs', { corpo: entrada }, opcoes);
  }

  /** POST /calculadora/base-calculo/is-mercadorias — base de cálculo do Imposto Seletivo. */
  calcularBaseCalculoIsMercadorias(
    entrada: BaseCalculoISMercadoriasInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<BaseCalculoISMercadoriasModel> {
    return this.dados('calcularISMercadorias', { corpo: entrada }, opcoes);
  }

  // =========================================================================
  // NFS-e
  // =========================================================================

  /** POST /calculadora/nfse/base-calculo */
  calcularBaseCalculoNfse(entrada: NfseBaseCalculoInput | CorpoBruto, opcoes?: OpcoesRequisicao): Promise<NfseBaseCalculoOutput> {
    return this.dados('calcularBaseCalculo', { corpo: entrada }, opcoes);
  }

  /** POST /calculadora/nfse/indicador-operacao/validate */
  validarIndicadorOperacaoNfse(
    entrada: NfseValidacaoIndicadorOperacaoInput | CorpoBruto,
    opcoes?: OpcoesRequisicao,
  ): Promise<NfseValidacaoIndicadorOperacaoOutput> {
    return this.dados('validarIndicadorOperacao', { corpo: entrada }, opcoes);
  }

  /** GET /calculadora/nfse/local-operacao */
  consultarLocalOperacaoNfse(
    query: QueryDe<'consultarLocalOperacao'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarLocalOperacao'>> {
    return this.dados('consultarLocalOperacao', { query }, opcoes);
  }

  /** GET /calculadora/nfse/indicador-operacao */
  listarIndicadoresOperacaoNfse(
    query: QueryDe<'consultarIndicadoresOperacao'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarIndicadoresOperacao'>> {
    return this.dados('consultarIndicadoresOperacao', { query }, opcoes);
  }

  /** GET /calculadora/nfse/locais-fornecimento */
  listarLocaisFornecimentoNfse(
    query: QueryDe<'consultarLocaisFornecimento'> = {},
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarLocaisFornecimento'>> {
    return this.dados('consultarLocaisFornecimento', { query }, opcoes);
  }

  /** GET /calculadora/nfse/locais-incidencia */
  listarLocaisIncidenciaNfse(
    query: QueryDe<'consultarLocaisIncidencia'> = {},
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarLocaisIncidencia'>> {
    return this.dados('consultarLocaisIncidencia', { query }, opcoes);
  }

  /** GET /calculadora/nfse/situacoes-classificacoes-tributarias */
  listarSituacoesClassificacoesNfse(
    query: QueryDe<'consultarSituacoesClassificacoesPorNbs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarSituacoesClassificacoesPorNbs'>> {
    return this.dados('consultarSituacoesClassificacoesPorNbs', { query }, opcoes);
  }

  // =========================================================================
  // Dados abertos
  // =========================================================================

  /** GET /calculadora/dados-abertos/versao — versão do aplicativo e do banco de dados. */
  versao(opcoes?: OpcoesRequisicao): Promise<VersaoOutput> {
    return this.dados('consultarVersao', {}, opcoes);
  }

  /** GET /calculadora/dados-abertos/ufs */
  listarUfs(opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarUfs'>> {
    return this.dados('consultarUfs', {}, opcoes);
  }

  /** GET /calculadora/dados-abertos/ufs/municipios */
  listarMunicipios(siglaUf: string, opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarMunicipiosPorSiglaUf'>> {
    return this.dados('consultarMunicipiosPorSiglaUf', { query: { siglaUf } }, opcoes);
  }

  /** GET /calculadora/dados-abertos/situacoes-tributarias/cbs-ibs */
  listarSituacoesTributariasCbsIbs(
    query: QueryDe<'consultarCstsComClassificacoesCbsIbs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarCstsComClassificacoesCbsIbs'>> {
    return this.dados('consultarCstsComClassificacoesCbsIbs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/situacoes-tributarias/is */
  listarSituacoesTributariasIs(
    query: QueryDe<'consultarCstsComClassificacoesIs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarCstsComClassificacoesIs'>> {
    return this.dados('consultarCstsComClassificacoesIs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/situacoes-tributarias/imposto-seletivo */
  listarSituacoesTributariasImpostoSeletivo(
    query: QueryDe<'consultarSituacoesTributariasImpostoSeletivo'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarSituacoesTributariasImpostoSeletivo'>> {
    return this.dados('consultarSituacoesTributariasImpostoSeletivo', { query }, opcoes);
  }

  /**
   * GET /calculadora/dados-abertos/classificacoes-tributarias/{idSituacaoTributaria}
   * @deprecated Marcado como DEPRECATED no OpenAPI oficial.
   */
  listarClassificacoesTributariasPorIdSituacao(
    idSituacaoTributaria: number,
    query: QueryDe<'consultarClassificacoesTributariasPorIdSituacaoTributaria'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacoesTributariasPorIdSituacaoTributaria'>> {
    return this.dados(
      'consultarClassificacoesTributariasPorIdSituacaoTributaria',
      { caminho: { idSituacaoTributaria }, query },
      opcoes,
    );
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs */
  listarClassificacoesTributariasCbsIbs(
    query: QueryDe<'consultarClassificacoesTributariasCbsIbs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacoesTributariasCbsIbs'>> {
    return this.dados('consultarClassificacoesTributariasCbsIbs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{cst} */
  listarClassificacoesTributariasCbsIbsPorCst(
    cst: string,
    query: QueryDe<'listarPorCstCbsIbs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'listarPorCstCbsIbs'>> {
    return this.dados('listarPorCstCbsIbs', { caminho: { cst }, query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{cClassTrib} */
  consultarClassificacaoTributariaCbsIbs(
    cClassTrib: string,
    query: QueryDe<'consultarClassificacaoTributariaCbsIbsPorCodigo'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacaoTributariaCbsIbsPorCodigo'>> {
    return this.dados('consultarClassificacaoTributariaCbsIbsPorCodigo', { caminho: { cClassTrib }, query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/{siglaDfe}/{cClassTrib} */
  consultarValidadeClassificacaoTributariaPorDfe(
    siglaDfe: string,
    cClassTrib: string,
    query: QueryDe<'consultarValidadeDfeClassificacaoTributaria'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarValidadeDfeClassificacaoTributaria'>> {
    return this.dados('consultarValidadeDfeClassificacaoTributaria', { caminho: { siglaDfe, cClassTrib }, query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs/por-atores */
  listarClassificacoesTributariasCbsIbsPorAtores(
    query: QueryDe<'consultarClassificacoesTributariasCbsIbsPorAtores'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacoesTributariasCbsIbsPorAtores'>> {
    return this.dados('consultarClassificacoesTributariasCbsIbsPorAtores', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo */
  listarClassificacoesTributariasImpostoSeletivo(
    query: QueryDe<'consultarClassificacoesTributariasImpostoSeletivo'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacoesTributariasImpostoSeletivo'>> {
    return this.dados('consultarClassificacoesTributariasImpostoSeletivo', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/imposto-seletivo/{cst} */
  listarClassificacoesTributariasImpostoSeletivoPorCst(
    cst: string,
    query: QueryDe<'listarPorCstImpostoSeletivo'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'listarPorCstImpostoSeletivo'>> {
    return this.dados('listarPorCstImpostoSeletivo', { caminho: { cst }, query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/is/class-trib/{cClassTrib} */
  consultarClassificacaoTributariaIs(
    cClassTrib: string,
    query: QueryDe<'consultarClassificacaoTributariaIsPorCodigo'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarClassificacaoTributariaIsPorCodigo'>> {
    return this.dados('consultarClassificacaoTributariaIsPorCodigo', { caminho: { cClassTrib }, query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/nbs — códigos cClassTrib aplicáveis à NBS. */
  listarClassificacoesTributariasPorNbs(
    query: QueryDe<'listarClassificacoesTributariasPorNbs'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'listarClassificacoesTributariasPorNbs'>> {
    return this.dados('listarClassificacoesTributariasPorNbs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/nbs-aplicavel */
  validarNbsAplicavel(
    query: QueryDe<'validarNbsAplicavel'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'validarNbsAplicavel'>> {
    return this.dados('validarNbsAplicavel', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/classificacoes-tributarias/ncm-aplicavel */
  validarNcmAplicavel(
    query: QueryDe<'validarNcmAplicavel'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'validarNcmAplicavel'>> {
    return this.dados('validarNcmAplicavel', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/ncm */
  consultarNcm(query: QueryDe<'consultarNcm'>, opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarNcm'>> {
    return this.dados('consultarNcm', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/ncm/vigentes */
  listarNcmsVigentes(
    query: QueryDe<'consultarNcmsVigentes'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarNcmsVigentes'>> {
    return this.dados('consultarNcmsVigentes', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/nbs */
  consultarNbs(query: QueryDe<'consultarNbs'>, opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarNbs'>> {
    return this.dados('consultarNbs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/nbs/lista */
  listarNbs(query: QueryDe<'listarNbs'>, opcoes?: OpcoesRequisicao): Promise<RespostaDe<'listarNbs'>> {
    return this.dados('listarNbs', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/nbs-aplicaveis */
  listarNbsAplicaveis(
    query: QueryDe<'listarNbsAplicaveisPorClassificacao'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'listarNbsAplicaveisPorClassificacao'>> {
    return this.dados('listarNbsAplicaveisPorClassificacao', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/fundamentacoes-legais */
  listarFundamentacoesLegais(
    query: QueryDe<'consultarFundamentacoesLegais'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarFundamentacoesLegais'>> {
    return this.dados('consultarFundamentacoesLegais', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/aliquota-uniao — alíquota padrão/de referência da CBS. */
  consultarAliquotaUniao(
    query: QueryDe<'consultarAliquotaUniao'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarAliquotaUniao'>> {
    return this.dados('consultarAliquotaUniao', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/aliquota-uf — alíquota do IBS estadual. */
  consultarAliquotaUf(
    query: QueryDe<'consultarAliquotaUf'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarAliquotaUf'>> {
    return this.dados('consultarAliquotaUf', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/aliquota-municipio — alíquota do IBS municipal. */
  consultarAliquotaMunicipio(
    query: QueryDe<'consultarAliquotaMunicipio'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarAliquotaMunicipio'>> {
    return this.dados('consultarAliquotaMunicipio', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/dfe/grupos */
  listarGruposDfe(
    query: QueryDe<'consultarTiposDfeAgrupados'> = {},
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarTiposDfeAgrupados'>> {
    return this.dados('consultarTiposDfeAgrupados', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/ator/grupos */
  listarGruposAtores(
    query: QueryDe<'consultarAtoresAgrupados'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarAtoresAgrupados'>> {
    return this.dados('consultarAtoresAgrupados', { query }, opcoes);
  }

  /** GET /calculadora/dados-abertos/redutores-compra-governamental */
  listarRedutoresCompraGovernamental(
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarRedutoresCompraGovernamental'>> {
    return this.dados('consultarRedutoresCompraGovernamental', {}, opcoes);
  }

  /** GET /calculadora/dados-abertos/transferencias-cbs */
  listarTransferenciasCbs(opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarTransferenciasCBS'>> {
    return this.dados('consultarTransferenciasCBS', {}, opcoes);
  }

  /** GET /calculadora/dados-abertos/transferencias-ibs */
  listarTransferenciasIbs(opcoes?: OpcoesRequisicao): Promise<RespostaDe<'consultarTransferenciasIBS'>> {
    return this.dados('consultarTransferenciasIBS', {}, opcoes);
  }

  /** GET /calculadora/dados-abertos/nomenclatura/{siglaDfe}/{cClassTrib} */
  consultarNomenclatura(
    siglaDfe: string,
    cClassTrib: string,
    query: QueryDe<'consultarNomenclatura'>,
    opcoes?: OpcoesRequisicao,
  ): Promise<RespostaDe<'consultarNomenclatura'>> {
    return this.dados('consultarNomenclatura', { caminho: { siglaDfe, cClassTrib }, query }, opcoes);
  }

  // =========================================================================
  // Somente na versão offline (pacote baixado)
  // =========================================================================

  /** GET /versao/status — compara a versão local com a mais recente (apenas offline). */
  statusVersaoOffline(opcoes?: OpcoesRequisicao): Promise<VersaoOfflineOutput> {
    return this.dados('getVersaoStatus', {}, opcoes);
  }
}

function serializarCorpo(corpo: unknown): string | Uint8Array | ArrayBuffer {
  if (typeof corpo === 'string' || corpo instanceof Uint8Array || corpo instanceof ArrayBuffer) return corpo;
  return JSON.stringify(corpo);
}

function esperar(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve();
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', aoCancelar);
      resolve();
    }, ms);
    function aoCancelar() {
      clearTimeout(t);
      reject(new ErroRTC('requisição cancelada', { cause: signal?.reason }));
    }
    signal?.addEventListener('abort', aoCancelar, { once: true });
  });
}
