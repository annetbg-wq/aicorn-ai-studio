// CI only: same known fixture responses used by the existing Studio canary.
// The browser, intercepted requests, compile/status endpoint, and preview are real.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { runBrowser } from './browser.mjs';
import { startLocalServices } from './local-services.mjs';
import fixtures from '../e2e/live-canary-fixtures.cjs';
const local = await startLocalServices();
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 3 * 60_000);
const steps = new Map();
try {
  const job = { runId: randomUUID(), lease: randomUUID(), prompt: 'landing page for a simple counter product' };
  const rpc = async (path, input) => {
    assert.equal(input.runId, job.runId);
    assert.equal(input.lease, job.lease);
    if (path === 'step') {
      const messages = input.body.messages ?? [];
      const toText = value => Array.isArray(value) ? value.map(part => part?.text || '').join('\n') : String(value || '');
      const stream = Boolean(input.body.stream);
      const content = fixtures.responseTextForLLM(toText(messages[0]?.content), toText(messages.at(-1)?.content), stream);
      steps.set(input.stepId, JSON.stringify({ choices: [stream ? { delta: { content } } : { message: { content } }] }));
      console.log('Intercepted', input.stepName, 'stream=', stream, 'system=', toText(messages[0]?.content).slice(0, 180), 'result chars=', content.length);
      return { stepId: input.stepId };
    }
    if (path === 'state') {
      assert(steps.has(input.stepId));
      return { status: 'running', stepStatus: 'resolved', result: steps.get(input.stepId) };
    }
    throw new Error('unexpected operation');
  };
  const proof = await runBrowser(job, rpc, { signal: controller.signal, onProgress: console.log, onDebug: console.log, idleTimeoutMs: 45_000 });
  assert(steps.size > 0);
  assert.equal(proof.backendStatus, 'ready');
  assert(proof.rootChildCount > 0);
  assert(proof.textLength > 0);
  assert.equal(proof.ownershipReleased, true);
  console.log(JSON.stringify({ steps: steps.size, proof }));
} finally {
  clearTimeout(timeout);
  local.stop();
}
