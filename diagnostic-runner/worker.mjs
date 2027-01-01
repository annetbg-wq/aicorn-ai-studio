import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { runBrowser } from './browser.mjs';
import { startLocalServices } from './local-services.mjs';

const base = new URL(process.env.AIC_DIAGNOSTIC_MCP_URL ?? 'https://studio-mcp.bachopus.com');
const token = process.env.AIC_DIAGNOSTIC_RUNNER_TOKEN;
if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' ||
    base.search || base.hash || !token || token.length < 32) throw new Error('Invalid runner configuration');
const rpc = async (path, body = {}) => {
  const response = await fetch(new URL('/internal/diagnostic-runner/' + path, base), {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('runner RPC ' + response.status);
  return response.json();
};
let stopping = false;
let controller;
let lastSuccess = 0;
let local;
let active = false;
const health = createServer((req, res) => {
  if (req.url !== '/health' || req.method !== 'GET') { res.writeHead(404).end(); return; }
  const healthy = !!local?.healthy() && Date.now() - lastSuccess < 90_000;
  res.writeHead(healthy ? 200 : 503, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: healthy, active }));
});
const shutdown = () => { stopping = true; controller?.abort(); local?.stop(); health.close(); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
health.listen(Number(process.env.PORT ?? 8788), '0.0.0.0');
try {
  local = await startLocalServices();
  while (!stopping) {
    if (!local.healthy()) throw new Error('local services unavailable');
    let job;
    try { ({ job } = await rpc('claim')); lastSuccess = Date.now(); }
    catch { await delay(3000); continue; }
    if (!job) { await delay(2500); continue; }
    active = true;
    controller = new AbortController();
    const lease = { runId: job.runId, lease: job.lease };
    const timeout = setTimeout(() => controller.abort(), 20 * 60_000);
    let terminating = false;
    const heartbeat = (async () => {
      while (!terminating && !controller.signal.aborted) {
        await delay(10_000, undefined, { signal: controller.signal }).catch(() => {});
        if (terminating || controller.signal.aborted) break;
        try {
          const state = await rpc('heartbeat', lease);
          lastSuccess = Date.now();
          if (state.status !== 'running') controller.abort();
        } catch {
          if (Date.now() - lastSuccess > 60_000) controller.abort();
        }
      }
    })();
    try {
      const proof = await runBrowser(job, rpc, { signal: controller.signal });
      await rpc('finish', { ...lease, status: 'completed', proof });
    } catch (error) {
      // Never publish browser exceptions or URLs that may contain session data.
      const reason = stopping ? 'runner_interrupted' : controller.signal.aborted || error?.message === 'timeout'
        ? 'timeout' : error?.message === 'quality_blocked' ? 'quality_blocked' : error?.message === 'compile_failed' ? 'compile_failed' : 'browser_failed';
      await rpc('finish', { ...lease, status: 'failed', reason }).catch(() => {});
      console.error('Diagnostic run ended:', reason);
    } finally {
      terminating = true; controller.abort(); clearTimeout(timeout);
      await heartbeat;
      active = false; controller = undefined;
    }
  }
} finally { local?.stop(); health.close(); }
