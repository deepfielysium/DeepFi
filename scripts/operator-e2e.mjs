#!/usr/bin/env node
// Local end to end for the operator backend. No chain, no key, no model.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 18787;
const base = `http://127.0.0.1:${port}`;

function waitFor(url) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      try {
        const response = await fetch(url);
        if (response.ok) return resolve();
      } catch { /* process still opening the port */ }
      if (Date.now() - started > 5_000) return reject(new Error('backend did not open'));
      setTimeout(tick, 50);
    };
    tick();
  });
}

const child = spawn(process.execPath, [path.join(ROOT, 'scripts/operator-backend.mjs')], {
  env: { ...process.env, OPERATOR_BACKEND_PORT: String(port), OPERATOR_BACKEND_HOST: '127.0.0.1' },
  stdio: ['ignore', 'inherit', 'inherit'],
});

try {
  await waitFor(`${base}/health`);
  const health = await fetch(`${base}/health`);
  const healthBody = await health.json();
  if (!health.ok || healthBody.ok !== true) throw new Error('health did not report the process up');

  const answered = await fetch(`${base}/answer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId: '4', modelId: '1' }),
  });
  const answer = await answered.json();
  if (!answered.ok || answer.content !== 'Call 4 for model 1 reached the operator process. No model ran.') {
    throw new Error(`unexpected answer: ${JSON.stringify(answer)}`);
  }

  const refused = await fetch(`${base}/answer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  const empty = await refused.json();
  if (refused.ok || empty.content !== '') throw new Error('an empty call was answered');

  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('exit', resolve));
  let down = false;
  try {
    await fetch(`${base}/health`);
  } catch {
    down = true;
  }
  if (!down) throw new Error('backend stayed up after stop');
  console.log('operator backend e2e passed');
} catch (error) {
  child.kill('SIGTERM');
  console.error(error.message ?? error);
  process.exit(1);
}
