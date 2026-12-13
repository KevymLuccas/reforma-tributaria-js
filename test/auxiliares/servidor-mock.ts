// Servidor HTTP local (node:http) que grava as requisições recebidas e responde
// com bytes fornecidos pelo teste (ex.: as saídas oficiais, sem reprocessar).
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RequisicaoGravada {
  metodo: string;
  /** Caminho + query, como recebido (ex.: /api/calculadora/xml/generate?tipo=nfe). */
  url: string;
  caminho: string;
  query: URLSearchParams;
  headers: IncomingHttpHeaders;
  corpo: Buffer;
}

export interface RespostaMock {
  status?: number;
  headers?: Record<string, string>;
  corpo?: string | Uint8Array;
  /** Atraso antes de responder (para testar timeout). */
  atrasoMs?: number;
  /** Derruba a conexão sem responder (para testar falha de rede). */
  derrubar?: boolean;
}

export type Responder = (req: RequisicaoGravada, indice: number) => RespostaMock | Promise<RespostaMock>;

export interface ServidorMock {
  baseUrl: string;
  requisicoes: RequisicaoGravada[];
  responder: Responder;
  fechar(): Promise<void>;
}

export async function iniciarServidorMock(responder: Responder = () => ({ status: 200 })): Promise<ServidorMock> {
  const requisicoes: RequisicaoGravada[] = [];
  const estado: ServidorMock = {
    baseUrl: '',
    requisicoes,
    responder,
    fechar: async () => {},
  };
  const servidor: Server = createServer((req, res) => {
    const partes: Buffer[] = [];
    req.on('data', (p: Buffer) => partes.push(p));
    req.on('end', async () => {
      const u = new URL(req.url ?? '/', 'http://localhost');
      const gravada: RequisicaoGravada = {
        metodo: req.method ?? '',
        url: req.url ?? '',
        caminho: u.pathname,
        query: u.searchParams,
        headers: req.headers,
        corpo: Buffer.concat(partes),
      };
      requisicoes.push(gravada);
      try {
        const r = await estado.responder(gravada, requisicoes.length - 1);
        if (r.atrasoMs) await new Promise((ok) => setTimeout(ok, r.atrasoMs));
        if (r.derrubar) {
          req.socket.destroy();
          return;
        }
        res.writeHead(r.status ?? 200, r.headers ?? {});
        res.end(r.corpo === undefined ? undefined : Buffer.from(r.corpo));
      } catch (erro) {
        res.writeHead(599);
        res.end(String(erro));
      }
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, 'localhost', ok));
  const { port } = servidor.address() as AddressInfo;
  estado.baseUrl = `http://localhost:${port}/api`;
  estado.fechar = () =>
    new Promise<void>((ok) => {
      servidor.closeAllConnections();
      servidor.close(() => ok());
    });
  return estado;
}

/** Uma porta local onde (quase certamente) não há ninguém escutando. */
export async function portaFechada(): Promise<number> {
  const s = createServer();
  await new Promise<void>((ok) => s.listen(0, 'localhost', ok));
  const { port } = s.address() as AddressInfo;
  await new Promise<void>((ok) => s.close(() => ok()));
  return port;
}

export const JSON_HEADERS = { 'content-type': 'application/json' };
