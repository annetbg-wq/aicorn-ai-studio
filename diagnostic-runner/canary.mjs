// CI only: same known fixture responses used by the existing Studio canary.
// The browser, intercepted requests, compile/status endpoint, and preview are real.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { runBrowser } from './browser.mjs';
import { startLocalServices } from './local-services.mjs';
import fixtures from '../e2e/live-canary-fixtures.cjs';
const local = await startLocalServices();
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 2 * 60_000);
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
      const system = toText(messages[0]?.content);
      const content = system.includes("Rewrite the user's product idea")
        ? 'Create a single-page counter product landing: visible count, increment action, and product proof tabs. No authentication, extra routes or external data.'
        : system.includes('market/product strategist')
          ? JSON.stringify({ appName: 'Live Canary Counter', summary: 'A single landing page with a clear value proposition and an interactive counter.',
              skeleton: 'landing-page', pages: [{ path: '/', name: 'Counter', file: 'src/App.tsx', purpose: 'Show counter and product proof' }],
              fileTree: { 'src/App.tsx': 'Interactive counter and product proof', 'src/config/app.ts': 'Product identity and CTA labels', 'src/data/content.ts': 'Product copy and proof panels' },
              dataModel: 'Local count and active proof tab; no authentication or remote data.',
              contextContract: 'Builder owns architecture, implementation, and self-test.',
              notes: ['One route; preserve the landing product slot contract.'] })
          : fixtures.responseTextForLLM(system, toText(messages.at(-1)?.content), stream);
      steps.set(input.stepId, JSON.stringify({ choices: [stream ? { delta: { content }, finish_reason: 'stop' } : { message: { content } }] }));
      console.log('Intercepted', input.stepName, 'stream=', stream, 'system=', toText(messages[0]?.content).slice(0, 180), 'result chars=', content.length);
      return { stepId: input.stepId };
    }
    if (path === 'state') {
      assert(steps.has(input.stepId));
      return { status: 'running', stepStatus: 'resolved', result: steps.get(input.stepId) };
    }
    throw new Error('unexpected operation');
  };
  const proof = await runBrowser(job, rpc, { signal: controller.signal, onProgress: console.log, onDebug: console.log, idleTimeoutMs: 45_000,
    verifyPreview: async frame => {
      await frame.locator('[data-testid="live-canary-surface"]').waitFor({ state: 'visible', timeout: 10_000 });
      const count = frame.locator('[data-testid="count-value"]');
      assert.equal((await count.innerText()).trim(), '0');
      await frame.getByRole('button', { name: 'Increment', exact: true }).click({ timeout: 5000 });
      await frame.locator('[data-testid="count-value"]').filter({ hasText: /^1$/ }).waitFor({ state: 'visible', timeout: 5000 });
    } });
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
