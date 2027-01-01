import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export const STUDIO = 'http://127.0.0.1:5183';
export const BUILD_ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|rev_[0-9]{1,20}_[a-z0-9]{1,32})$/i;
export function safeChildEnvironment() {
  return Object.fromEntries(Object.entries({
    PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8',
    PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH,
    TMPDIR: '/tmp',
  }).filter(([, value]) => value !== undefined));
}
export function permittedURL(raw) {
  const url = new URL(raw);
  return url.protocol === 'http:' && url.hostname === '127.0.0.1' &&
    ['5183', '3000'].includes(url.port);
}
export function matchesPreviewURL(raw, buildId) {
  if (!raw || !BUILD_ID.test(buildId)) return false;
  const url = new URL(raw, STUDIO);
  return permittedURL(url.href) &&
    (url.pathname === '/preview/' + buildId || url.pathname.startsWith('/preview/' + buildId + '/'));
}
export async function runBrowser(job, rpc, { signal, onProgress = () => {}, onDebug, verifyPreview, idleTimeoutMs = 0 } = {}) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({
    headless: true, env: safeChildEnvironment(), args: ['--disable-dev-shm-usage'],
  });
  const abort = () => { void browser.close().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    signal?.throwIfAborted();
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    await context.routeWebSocket('**/*', socket => socket.close());
    const page = await context.newPage();
    const relay = new Map();
    let stepCount = 0;
    let buildId = null;
    let ownershipReleased = false;
    let promotedRevision = null;
    let finalReady = false;
    let terminalCompileFailure = false;
    let lastStepAt = Date.now();
    if (onDebug) {
      page.on('pageerror', error => onDebug('pageerror: ' + error.message));
      page.on('requestfailed', request => {
        const url = new URL(request.url());
        if (permittedURL(url.href)) onDebug('requestfailed: ' + url.pathname + ' ' + request.failure()?.errorText);
      });
    }
    page.on('console', async msg => {
      if (onDebug && /\[|error|fail|build|preview/i.test(msg.text())) onDebug('console: ' + msg.text().slice(0, 800));
      if (!msg.text().includes('[preview-timeline]')) return;
      const values = await Promise.all(msg.args().map(arg => arg.jsonValue().catch(() => null)));
      const line = values.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join(' ');
      if (line.includes('controller_compiling')) {
        const id = line.match(/"buildId"\s*:\s*"([^"]+)"/)?.[1];
        if (id && BUILD_ID.test(id) && !line.includes('"buildStage":"skeleton"')) { buildId = id; ownershipReleased = false; promotedRevision = null; finalReady = false; }
      }
      if (line.includes('ready_set') && (line.includes('"buildStage":"final"') || line.includes('"buildStage":"repair"')) &&
          line.includes('"buildId":"' + buildId + '"')) finalReady = true;
      if (line.includes('generation_preview_ownership_released')) {
        ownershipReleased = true;
        promotedRevision = line.match(/"activeRevisionId"\s*:\s*"([^"]+)"/)?.[1] ?? null;
      }
      if (line.includes('final_stop_reason') && /compile_failed|build_failed/i.test(line)) terminalCompileFailure = true;
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      try {
        if (!permittedURL(url.href)) { await route.abort(); return; }
        if (url.origin === STUDIO && url.pathname.startsWith('/__aic_runner/')) {
          if (request.frame() !== page.mainFrame() || request.method() !== 'POST') {
            await route.fulfill({ status: 403, body: '{}' }); return;
          }
          const body = request.postDataJSON();
          if (body.runId !== job.runId) { await route.fulfill({ status: 403, body: '{}' }); return; }
          const lease = { runId: job.runId, lease: job.lease };
          if (url.pathname === '/__aic_runner/step') {
            lastStepAt = Date.now();
            if (++stepCount > 100) throw new Error('step limit');
            const stepId = randomUUID();
            const endpoint = new URL(body.endpoint);
            const llmBody = body.body;
            // Never forward headers, URL credentials, query strings, or the runner credential.
            const result = await rpc('step', { ...lease, stepId,
              stepName: String(body.stepName).slice(0, 160),
              endpoint: endpoint.origin + endpoint.pathname, body: llmBody });
            relay.set(result.stepId, true);
            await route.fulfill({ json: { stepId: result.stepId } });
            return;
          }
          if (url.pathname === '/__aic_runner/state' && relay.has(body.stepId)) {
            await route.fulfill({ json: await rpc('state', { ...lease, stepId: body.stepId }) });
            return;
          }
          await route.fulfill({ status: 404, body: '{}' }); return;
        }
        // An LLM call escaping interception must fail, not hit a real provider.
        if (url.pathname.includes('llm-proxy')) { await route.abort(); return; }
        await route.continue();
      } catch {
        await route.fulfill({ status: 503, body: '{}' }).catch(() => {});
      }
    });
    await page.addInitScript(({ runId }) => {
      if (location.origin !== 'http://127.0.0.1:5183' || window.top !== window) return;
      localStorage.setItem('AIC_DEV_AUTH_BYPASS', '1');
      localStorage.setItem('AIC_E2E_LIVE_GENERATION_CANARY', '1');
      localStorage.setItem('OPENROUTER_API_KEY', 'runner-intercept-only');
      localStorage.setItem('AGENT_CONFIG_agent_build', JSON.stringify({ provider: 'openrouter', modelId: 'openai/gpt-4o-mini' }));
      localStorage.setItem('AGENT_CONFIG_agent_build__source', 'user_set');
      sessionStorage.setItem('AIC_DIAGNOSTIC_RUN_ID', runId);
    }, { runId: job.runId });
    await page.goto(STUDIO + '/studio', { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.locator('[title="System Engine"]').click({ timeout: 30_000 });
    const textarea = page.locator('textarea').first();
    await textarea.fill(job.prompt);
    await textarea.press('Enter');
    // Only use the same send-button fallback as the existing canary if the
    // original text is still in the editor; never submit a consumed prompt twice.
    await delay(500, undefined, { signal });
    if (await textarea.inputValue().catch(() => '') === job.prompt) {
      const button = textarea.locator('xpath=following-sibling::button[not(@disabled) and not(@title="Stop generation")]').first();
      if (await button.isVisible().catch(() => false)) await button.click({ force: true, timeout: 3000 });
    }
    onProgress('prompt_sent');
    // Do not submit the same prompt twice; only confirm visible generation cards.
    const deadline = Date.now() + 19 * 60_000;
    let lastProgress = null;
    while (Date.now() < deadline) {
      signal?.throwIfAborted();
      for (const selector of ['[data-testid="surface-choice-btn-app"]',
        '[data-testid="generation-plan-card"] [data-testid="confirm-plan-btn"]']) {
        const btn = page.locator(selector).last();
        if (await btn.isVisible().catch(() => false)) await btn.click({ timeout: 3_000 }).catch(() => {});
      }
      if (idleTimeoutMs && !buildId && Date.now() - lastStepAt > idleTimeoutMs) {
        onDebug?.('No build event after last LLM step. UI: ' + (await page.locator('body').innerText().catch(() => '')).slice(-6000));
        throw new Error('no_compile_after_steps');
      }
      if (terminalCompileFailure) throw new Error('compile_failed');
      const body = await page.locator('body').innerText({ timeout: 2000 }).catch(() => '');
      if (ownershipReleased && (body.includes('Files were generated, but preview is blocked') || body.includes('Превью не готово.'))) {
        onDebug?.('Studio explicitly blocked preview: ' + body.slice(-4000));
        throw new Error('quality_blocked');
      }
      if (body.includes('Open Settings') && body.includes('Agent Models')) throw new Error('browser_failed');
      if (buildId) {
        const token = await page.evaluate(() => sessionStorage.getItem('AIC_PREVIEW_SESSION_ID')).catch(() => null);
        const statusResponse = await page.request.get(STUDIO + '/api/preview/' + buildId + '/status', {
          headers: { 'X-Preview-Session': token ?? '' }, timeout: 5000,
        }).catch(() => null);
        if (onDebug && statusResponse && !statusResponse.ok()) onDebug('preview status HTTP ' + statusResponse.status());
        const status = statusResponse?.ok() ? (await statusResponse.json().catch(() => null))?.status : null;
        if (status && status !== lastProgress) { lastProgress = status; onProgress('build_' + status); }
        const iframe = page.locator('[data-testid="preview-iframe"]').last();
        if (status === 'ready' && finalReady && ownershipReleased && (!promotedRevision || promotedRevision === buildId) && await iframe.isVisible().catch(() => false)) {
          // The preview iframe is sandboxed. The parent document may not read
          // contentDocument; use the browser automation's frame context instead.
          const src = await iframe.getAttribute('src').catch(() => null);
          const previewURL = src ? new URL(src, STUDIO) : null;
          const frame = page.frameLocator('[data-testid="preview-iframe"]').last();
          const view = await frame.locator('#root').evaluate(root => ({
            rootChildCount: root.children.length,
            textLength: root.textContent?.trim().length ?? 0,
          }), undefined, { timeout: 1500 }).catch(() => null);
          if (stepCount > 0 && view?.rootChildCount > 0 && matchesPreviewURL(src, buildId)) {
            if (verifyPreview) await verifyPreview(frame);
            return { buildId, backendStatus: 'ready', rootChildCount: view.rootChildCount,
              textLength: view.textLength, ownershipReleased: true };
          }
          if (onDebug) onDebug('Final proof pending: ' + JSON.stringify({ hasIframeRoot: !!view?.rootChildCount,
            frameMatches: matchesPreviewURL(src, buildId), previewOrigin: previewURL?.origin, previewPath: previewURL?.pathname, stepCount, ownershipReleased, finalReady }));
        }
      }
      await delay(1500, undefined, { signal });
    }
    throw new Error('timeout');
  } finally {
    signal?.removeEventListener('abort', abort);
    await browser.close().catch(() => {});
  }
}
