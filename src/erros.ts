import type { ProblemDetail } from './tipos.js';

/** Classe base de todos os erros lançados por este pacote. */
export class ErroRTC extends Error {
  override name = 'ErroRTC';
  constructor(mensagem: string, opcoes?: { cause?: unknown }) {
    super(mensagem, opcoes);
  }
}

export interface DadosErroHttp {
  status: number;
  metodo: string;
  url: string;
  corpo: string;
  headers: Headers;
  problema?: ProblemDetail;
}

/**
 * A calculadora respondeu com status HTTP de erro (4xx/5xx). Quando o corpo é
 * `application/problem+json`, ele fica disponível em `problema`.
 */
export class ErroHttpRTC extends ErroRTC {
  override name = 'ErroHttpRTC';
  readonly status: number;
  readonly metodo: string;
  readonly url: string;
  /** Corpo bruto da resposta, como texto. */
  readonly corpo: string;
  readonly headers: Headers;
  /** Corpo de erro no formato RFC 9457 (problem+json), quando houver. */
  readonly problema?: ProblemDetail;

  constructor(dados: DadosErroHttp) {
    const detalhe = dados.problema?.detail ?? dados.problema?.title ?? resumir(dados.corpo);
    super(`${dados.metodo} ${dados.url} -> HTTP ${dados.status}${detalhe ? `: ${detalhe}` : ''}`);
    this.status = dados.status;
    this.metodo = dados.metodo;
    this.url = dados.url;
    this.corpo = dados.corpo;
    this.headers = dados.headers;
    if (dados.problema !== undefined) this.problema = dados.problema;
  }
}

/** A requisição excedeu `timeoutMs`. */
export class ErroTempoEsgotadoRTC extends ErroRTC {
  override name = 'ErroTempoEsgotadoRTC';
  constructor(
    readonly metodo: string,
    readonly url: string,
    readonly timeoutMs: number,
  ) {
    super(`${metodo} ${url} -> tempo esgotado após ${timeoutMs} ms`);
  }
}

/** Falha de rede (calculadora fora do ar, conexão recusada, DNS etc.). */
export class ErroRedeRTC extends ErroRTC {
  override name = 'ErroRedeRTC';
  constructor(
    readonly metodo: string,
    readonly url: string,
    causa: unknown,
  ) {
    const msg = causa instanceof Error ? (causaRaiz(causa) ?? causa.message) : String(causa);
    super(`${metodo} ${url} -> falha de rede: ${msg}. A calculadora está rodando nessa URL?`, { cause: causa });
  }
}

/** A resposta não pôde ser interpretada (ex.: JSON inválido). */
export class ErroRespostaInvalidaRTC extends ErroRTC {
  override name = 'ErroRespostaInvalidaRTC';
  constructor(
    readonly metodo: string,
    readonly url: string,
    readonly corpo: string,
    causa: unknown,
  ) {
    super(`${metodo} ${url} -> resposta inválida: ${causa instanceof Error ? causa.message : String(causa)}`, {
      cause: causa,
    });
  }
}

function resumir(texto: string): string {
  const t = texto.trim().replace(/\s+/g, ' ');
  return t.length > 300 ? `${t.slice(0, 300)}...` : t;
}

function causaRaiz(erro: Error): string | undefined {
  const c = (erro as { cause?: unknown }).cause;
  if (c instanceof Error) {
    const codigo = (c as { code?: unknown }).code;
    return typeof codigo === 'string' ? `${codigo} (${c.message})` : c.message;
  }
  return undefined;
}
