#!/usr/bin/env node
import { executarCli } from './cli/principal.js';

executarCli(process.argv.slice(2), {
  escreverSaida: (t) => process.stdout.write(t),
  escreverErro: (t) => process.stderr.write(t),
  env: process.env,
}).then(
  (codigo) => {
    process.exitCode = codigo;
  },
  (erro: unknown) => {
    process.stderr.write(`erro inesperado: ${erro instanceof Error ? (erro.stack ?? erro.message) : String(erro)}\n`);
    process.exitCode = 1;
  },
);
