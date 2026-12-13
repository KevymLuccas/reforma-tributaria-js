// Ajustes após o tsc: marca dist/cjs como CommonJS e confere o shebang do CLI.
import { chmod, readFile, writeFile } from 'node:fs/promises';

const raiz = new URL('../', import.meta.url);
await writeFile(new URL('dist/cjs/package.json', raiz), `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`);
await writeFile(new URL('dist/esm/package.json', raiz), `${JSON.stringify({ type: 'module' }, null, 2)}\n`);

const cli = new URL('dist/esm/cli.js', raiz);
const codigo = await readFile(cli, 'utf8');
if (!codigo.startsWith('#!/usr/bin/env node')) {
  throw new Error('dist/esm/cli.js sem shebang');
}
try {
  await chmod(cli, 0o755);
} catch {
  // Windows: sem efeito
}
console.log('pos-build: ok');