#!/usr/bin/env node
// Baixa o pacote offline OFICIAL da Calculadora de Tributos (Receita Federal/Serpro)
// direto da fonte oficial e o extrai em ./calculadora-oficial (ignorado pelo git).
// Nada é redistribuído por este projeto: o link vem, a cada execução, do endpoint
// oficial GET /calculadora/download/url?platform=jar (DownloadController.java do
// repositório ReceitaFederal/calculadora-rtc-regime-regular).
//
// Uso: node scripts/baixar-calculadora-oficial.mjs [--destino <dir>] [--sha256 <hex>] [--forcar]
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { get } from 'node:https';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const URL_ENDPOINT_OFICIAL =
  'https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora/download/url?platform=jar';

/** Pacote usado nos testes deste projeto (informativo: a Receita pode publicar versões novas). */
export const PACOTE_TESTADO = {
  versaoApp: '1.7.3-a286b4b3',
  versaoDb: 'V0074',
  bytes: 82_862_271,
  sha256: '3e00831630ed12cde4631289c7b494eaa0721fabc8f650c2f211ad431c4309b6',
};

export const ARQUIVOS_ESPERADOS = ['api-regime-geral.jar', 'calculadora/db/calculadora-pro.db'];

/** Consulta o endpoint oficial e devolve a URL do pacote, aceitando só HTTPS em domínio gov.br. */
export async function obterUrlDownload(endpoint = URL_ENDPOINT_OFICIAL, fetchImpl = globalThis.fetch) {
  const r = await fetchImpl(endpoint, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`endpoint oficial respondeu HTTP ${r.status}`);
  const corpo = await r.json();
  const url = corpo?.downloadUrl;
  if (typeof url !== 'string' || url === '') throw new Error('endpoint oficial não informou downloadUrl');
  const u = new URL(url);
  if (u.protocol !== 'https:' || !(u.hostname === 'gov.br' || u.hostname.endsWith('.gov.br'))) {
    throw new Error(`downloadUrl fora de um domínio oficial (https://*.gov.br): ${url}`);
  }
  return url;
}

function analisarArgs(args) {
  const opcoes = { destino: 'calculadora-oficial', sha256: undefined, forcar: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--destino') opcoes.destino = args[++i];
    else if (a === '--sha256') opcoes.sha256 = args[++i]?.toLowerCase();
    else if (a === '--forcar') opcoes.forcar = true;
    else throw new Error(`opção desconhecida: ${a}`);
  }
  if (!opcoes.destino) throw new Error('--destino exige um valor');
  return opcoes;
}

/**
 * Download com node:https (o fetch global corta a conexão TCP em 10 s, e o servidor de
 * arquivos oficial às vezes demora mais que isso para aceitar a conexão).
 */
function baixarPara(url, arquivo) {
  return new Promise((ok, falha) => {
    const req = get(url, { timeout: 120_000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        falha(new Error(`download respondeu HTTP ${res.statusCode}`));
        return;
      }
      pipeline(res, createWriteStream(arquivo)).then(ok, falha);
    });
    req.on('timeout', () => req.destroy(new Error('sem resposta do servidor oficial em 120 s')));
    req.on('error', falha);
  });
}

function extrair(zip, destino) {
  // bsdtar (Windows 10+, macOS) extrai zip; no Linux, GNU tar não: usa unzip.
  const tar = spawnSync('tar', ['-xf', zip, '-C', destino], { stdio: 'inherit' });
  if (tar.status === 0) return;
  const unzip = spawnSync('unzip', ['-o', '-q', zip, '-d', destino], { stdio: 'inherit' });
  if (unzip.status !== 0) throw new Error('não foi possível extrair o zip (instale "unzip" ou um tar com suporte a zip)');
}

async function principal() {
  const opcoes = analisarArgs(process.argv.slice(2));
  const raiz = fileURLToPath(new URL('../', import.meta.url));
  const destino = resolve(raiz, opcoes.destino);
  const zip = resolve(destino, 'calculadora-jar.zip');

  if (!opcoes.forcar && ARQUIVOS_ESPERADOS.every((f) => existsSync(resolve(destino, f)))) {
    console.log(`já existe em ${opcoes.destino}/ (use --forcar para baixar de novo)`);
    return;
  }
  mkdirSync(destino, { recursive: true });

  console.log(`consultando ${URL_ENDPOINT_OFICIAL}`);
  const url = await obterUrlDownload();
  for (let tentativa = 1; ; tentativa++) {
    console.log(`baixando ${url}${tentativa > 1 ? ` (tentativa ${tentativa})` : ''}`);
    try {
      await baixarPara(url, zip);
      break;
    } catch (erro) {
      const msg = erro instanceof Error ? `${erro.message}${erro.code ? ` (${erro.code})` : ''}` : String(erro);
      if (tentativa >= 4) throw new Error(msg);
      console.warn(`falhou: ${msg}; tentando de novo`);
      await new Promise((ok) => setTimeout(ok, 2000 * tentativa));
    }
  }

  const conteudo = readFileSync(zip);
  const sha256 = createHash('sha256').update(conteudo).digest('hex');
  console.log(`${conteudo.length} bytes, sha256 ${sha256}`);
  if (opcoes.sha256 && opcoes.sha256 !== sha256) {
    rmSync(zip);
    throw new Error(`sha256 diferente do informado em --sha256 (${opcoes.sha256}); arquivo removido`);
  }
  console.log(
    sha256 === PACOTE_TESTADO.sha256
      ? `igual ao pacote testado neste projeto (${PACOTE_TESTADO.versaoApp} / ${PACOTE_TESTADO.versaoDb})`
      : 'pacote diferente do testado neste projeto (provavelmente uma versão nova publicada pela Receita)',
  );

  extrair(zip, destino);
  for (const f of ARQUIVOS_ESPERADOS) {
    if (!existsSync(resolve(destino, f))) throw new Error(`arquivo esperado não encontrado após extrair: ${f}`);
  }
  rmSync(zip);
  console.log(`pronto: ${opcoes.destino}/`);
  console.log('para subir (Java 25):');
  console.log(`  cd ${opcoes.destino} && java -Dspring.profiles.active=offline -jar api-regime-geral.jar`);
  console.log('ou, com Docker: docker compose up -d');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  principal().catch((erro) => {
    console.error(`erro: ${erro instanceof Error ? erro.message : String(erro)}`);
    process.exitCode = 1;
  });
}
