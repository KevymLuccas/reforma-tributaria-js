import { readFile } from 'node:fs/promises';
import { CalculadoraRTC, URL_PADRAO, type RespostaRTC } from '../cliente.js';
import { ErroHttpRTC, ErroRTC } from '../erros.js';
import type { NomeOperacao, SubtipoXml, TipoXmlGeracao, TipoXmlValidacao } from '../tipos.js';
import { VERSAO_PACOTE } from '../versao.js';

/** Entrada/saída do CLI (injetável nos testes). */
export interface IoCli {
  escreverSaida(texto: string): void;
  escreverErro(texto: string): void;
  env: Record<string, string | undefined>;
  lerArquivo?(caminho: string): Promise<Uint8Array>;
  lerEntradaPadrao?(): Promise<Uint8Array>;
  fetch?: typeof globalThis.fetch;
}

export const SAIDA_OK = 0;
export const SAIDA_ERRO_API = 1;
export const SAIDA_USO = 2;

const TIPOS_GERACAO = ['nfe', 'nfce', 'cte', 'cte-simplificado', 'bpe', 'bpe-tm', 'nf3e'] as const;
const TIPOS_VALIDACAO = ['nfe', 'nfce', 'nfse', 'cte', 'cte-simplificado', 'bpe', 'bpe-tm', 'nf3e'] as const;
const SUBTIPOS = ['grupo', 'nota'] as const;

export const AJUDA = `reforma-tributaria ${VERSAO_PACOTE}
CLI (não oficial) da Calculadora de Tributos da Reforma Tributária do Consumo (Receita Federal).

Uso:
  reforma-tributaria calcular <arquivo.json|->  [--observabilidade]
  reforma-tributaria versao
  reforma-tributaria base-unificada <arquivo.json|->
  reforma-tributaria pedagio <arquivo.json|->
  reforma-tributaria gerar-xml <roc.json|-> --tipo <${TIPOS_GERACAO.join('|')}>
  reforma-tributaria validar-xml <arquivo.xml|-> --tipo <${TIPOS_VALIDACAO.join('|')}> --subtipo <grupo|nota>
  reforma-tributaria erro <codigo>              (ex.: REG-011)
  reforma-tributaria ajuda | --help | --version

Opções:
  --url <url>        URL base da API (padrão: $RTC_BASE_URL ou ${URL_PADRAO})
  --timeout <ms>     tempo máximo por requisição (padrão 30000)
  --compacto         imprime JSON sem indentação

O arquivo é enviado exatamente como está (byte a byte). Use "-" para ler da entrada padrão.
A resposta vai para a saída padrão; versões da calculadora e avisos de dados
simulados vão para a saída de erro.

Códigos de saída: 0 ok, 1 erro da calculadora/rede, 2 uso incorreto.`;

interface ArgsCli {
  posicionais: string[];
  opcoes: Map<string, string | true>;
}

const OPCOES_COM_VALOR = new Set(['url', 'timeout', 'tipo', 'subtipo']);

function analisarArgs(args: readonly string[]): ArgsCli {
  const posicionais: string[] = [];
  const opcoes = new Map<string, string | true>();
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-' || !a.startsWith('-')) {
      posicionais.push(a);
      continue;
    }
    if (a === '-h') {
      opcoes.set('help', true);
      continue;
    }
    if (a === '-v') {
      opcoes.set('version', true);
      continue;
    }
    if (!a.startsWith('--')) throw new ErroUso(`opção desconhecida: ${a}`);
    const [nome, valorIgual] = a.slice(2).split(/=(.*)/s, 2) as [string, string | undefined];
    if (OPCOES_COM_VALOR.has(nome)) {
      const valor = valorIgual ?? args[++i];
      if (valor === undefined || valor === '') throw new ErroUso(`--${nome} exige um valor`);
      opcoes.set(nome, valor);
    } else if (['observabilidade', 'compacto', 'help', 'version'].includes(nome)) {
      opcoes.set(nome, true);
    } else {
      throw new ErroUso(`opção desconhecida: --${nome}`);
    }
  }
  return { posicionais, opcoes };
}

class ErroUso extends Error {}

/** Executa o CLI e devolve o código de saída. */
export async function executarCli(args: readonly string[], io: IoCli): Promise<number> {
  let parsed: ArgsCli;
  try {
    parsed = analisarArgs(args);
  } catch (erro) {
    io.escreverErro(`erro: ${(erro as Error).message}\n\n${AJUDA}\n`);
    return SAIDA_USO;
  }
  const { posicionais, opcoes } = parsed;
  const comando = posicionais[0];

  if (opcoes.has('version')) {
    io.escreverSaida(`${VERSAO_PACOTE}\n`);
    return SAIDA_OK;
  }
  if (opcoes.has('help') || comando === 'ajuda' || comando === 'help' || comando === undefined) {
    io.escreverSaida(`${AJUDA}\n`);
    return comando === undefined && !opcoes.has('help') ? SAIDA_USO : SAIDA_OK;
  }

  const uso = (msg: string): number => {
    io.escreverErro(`erro: ${msg}\nUse "reforma-tributaria ajuda" para ver os comandos.\n`);
    return SAIDA_USO;
  };

  const timeoutTxt = opcoes.get('timeout');
  let timeoutMs: number | undefined;
  if (typeof timeoutTxt === 'string') {
    timeoutMs = Number(timeoutTxt);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 0) return uso('--timeout deve ser um inteiro >= 0 (ms)');
  }
  const url = (opcoes.get('url') as string | undefined) ?? io.env['RTC_BASE_URL'] ?? URL_PADRAO;

  let cliente: CalculadoraRTC;
  try {
    cliente = new CalculadoraRTC({
      baseUrl: url,
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      ...(io.fetch ? { fetch: io.fetch } : {}),
    });
  } catch (erro) {
    return uso((erro as Error).message);
  }

  const lerEntrada = async (indice: number): Promise<Uint8Array> => {
    const caminho = posicionais[indice];
    if (caminho === undefined) throw new ErroUso(`informe o arquivo de entrada (ou "-" para a entrada padrão)`);
    if (caminho === '-') return io.lerEntradaPadrao ? io.lerEntradaPadrao() : lerEntradaPadraoProcesso();
    try {
      return io.lerArquivo ? await io.lerArquivo(caminho) : new Uint8Array(await readFile(caminho));
    } catch (erro) {
      throw new ErroUso(`não foi possível ler "${caminho}": ${(erro as Error).message}`);
    }
  };

  const imprimir = (r: RespostaRTC<unknown>): void => {
    if (r.versaoApp || r.versaoDb) {
      io.escreverErro(`calculadora: app ${r.versaoApp ?? '?'} / base ${r.versaoDb ?? '?'}\n`);
    }
    if (r.avisoDadosSimulados) {
      const a = r.avisoDadosSimulados;
      io.escreverErro(`aviso (dados simulados ${a.codigo} ${a.nome}): ${a.descricao}\n`);
    }
    if (typeof r.dados === 'string') {
      io.escreverSaida(r.dados.endsWith('\n') ? r.dados : `${r.dados}\n`);
    } else if (r.dados !== undefined) {
      io.escreverSaida(`${JSON.stringify(r.dados, null, opcoes.has('compacto') ? undefined : 2)}\n`);
    }
  };

  const chamar = async (op: NomeOperacao, p: Parameters<CalculadoraRTC['requisitar']>[1]) => {
    imprimir(await cliente.requisitar(op, p));
    return SAIDA_OK;
  };

  try {
    switch (comando) {
      case 'calcular': {
        const corpo = await lerEntrada(1);
        return await chamar(opcoes.has('observabilidade') ? 'calcularTributosObservabilidade' : 'calcularTributos', {
          corpo,
        });
      }
      case 'versao':
        return await chamar('consultarVersao', {});
      case 'base-unificada':
        return await chamar('calcularBaseUnificada', { corpo: await lerEntrada(1) });
      case 'pedagio':
        return await chamar('calcularTributo', { corpo: await lerEntrada(1) });
      case 'gerar-xml': {
        const tipo = opcoes.get('tipo');
        if (typeof tipo !== 'string' || !(TIPOS_GERACAO as readonly string[]).includes(tipo)) {
          return uso(`--tipo deve ser um de: ${TIPOS_GERACAO.join(', ')}`);
        }
        return await chamar('generate', { corpo: await lerEntrada(1), query: { tipo: tipo as TipoXmlGeracao } });
      }
      case 'validar-xml': {
        const tipo = opcoes.get('tipo');
        const subtipo = opcoes.get('subtipo');
        if (typeof tipo !== 'string' || !(TIPOS_VALIDACAO as readonly string[]).includes(tipo)) {
          return uso(`--tipo deve ser um de: ${TIPOS_VALIDACAO.join(', ')}`);
        }
        if (typeof subtipo !== 'string' || !(SUBTIPOS as readonly string[]).includes(subtipo)) {
          return uso(`--subtipo deve ser um de: ${SUBTIPOS.join(', ')}`);
        }
        return await chamar('validate', {
          corpo: await lerEntrada(1),
          query: { tipo: tipo as TipoXmlValidacao, subtipo: subtipo as SubtipoXml },
        });
      }
      case 'erro': {
        const codigo = posicionais[1];
        if (!codigo) return uso('informe o código do erro, ex.: REG-011');
        return await chamar('buscarErro', { query: { codigo } });
      }
      default:
        return uso(`comando desconhecido: ${comando}`);
    }
  } catch (erro) {
    if (erro instanceof ErroUso) return uso(erro.message);
    if (erro instanceof ErroHttpRTC) {
      io.escreverErro(`erro: ${erro.message}\n`);
      if (erro.corpo.trim() !== '') io.escreverErro(`${erro.corpo.trim()}\n`);
      return SAIDA_ERRO_API;
    }
    if (erro instanceof ErroRTC) {
      io.escreverErro(`erro: ${erro.message}\n`);
      return SAIDA_ERRO_API;
    }
    throw erro;
  }
}

async function lerEntradaPadraoProcesso(): Promise<Uint8Array> {
  const partes: Uint8Array[] = [];
  for await (const parte of process.stdin) partes.push(parte as Uint8Array);
  return new Uint8Array(Buffer.concat(partes));
}
