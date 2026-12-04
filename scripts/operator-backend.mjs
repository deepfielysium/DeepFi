#!/usr/bin/env node
// The computer the operator heartbeat represents. Bind it to localhost on the
// VPS. It does not run a model and it does not buy a machine.
//
// GET /health is 200 only while this process is up.
// POST /answer { callId, modelId } returns the text this process actually
// produced. The operator submits the hash of that text and nothing else.
import { createServer } from 'node:http';

const host = process.env.OPERATOR_BACKEND_HOST || '127.0.0.1';
const port = Number(process.env.OPERATOR_BACKEND_PORT || 8787);

export function answerFor(body) {
  const callId = String(body?.callId ?? '');
  const modelId = String(body?.modelId ?? '');
  if (!/^[0-9]+$/.test(callId) || callId === '0') return '';
  if (!/^[0-9]+$/.test(modelId) || modelId === '0') return '';
  return `Call ${callId} for model ${modelId} reached the operator process. No model ran.`;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4096) {
        reject(new Error('body too large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

function send(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
  response.end(body);
}

export function createBackend() {
  return createServer(async (request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === '/health') {
      send(response, 200, { ok: true });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/answer') {
      try {
        const content = answerFor(await readJson(request));
        send(response, content ? 200 : 422, { content });
      } catch {
        send(response, 422, { content: '' });
      }
      return;
    }
    send(response, 404, { content: '' });
  });
}

const ranDirect = process.argv[1] && process.argv[1].endsWith('operator-backend.mjs');
if (ranDirect) {
  const server = createBackend();
  server.listen(port, host, () => {
    console.error(`operator backend on http://${host}:${port}`);
  });
  const close = () => server.close(() => process.exit(0));
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}
