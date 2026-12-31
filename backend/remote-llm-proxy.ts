import type { Express } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const hosts = new Set([
  'openrouter.ai', 'api.anthropic.com', 'api.openai.com',
  'generativelanguage.googleapis.com', 'api.deepseek.com', 'api.mistral.ai', 'api.groq.com',
]);
const headerNames = new Set([
  'authorization', 'content-type', 'accept', 'x-api-key', 'anthropic-version',
  'anthropic-beta', 'x-goog-api-key', 'http-referer', 'x-title',
]);
const maxConcurrent = 6;
let active = 0;

export function allowedLlmEndpoint(raw: unknown, method: string): URL | null {
  if (typeof raw !== 'string' || raw.length > 4096 || !['GET', 'POST'].includes(method)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || !hosts.has(url.hostname)) return null;
    const path = url.pathname;
    if (method === 'GET') {
      return /^\/(?:api\/|openai\/)?v1(?:beta)?\/(?:openai\/)?models\/?$/.test(path) ? url : null;
    }
    if (/^\/(?:api\/|openai\/)?v1(?:beta)?\/(?:openai\/)?(?:chat\/completions|messages|responses)\/?$/.test(path)) return url;
    if (url.hostname === 'generativelanguage.googleapis.com' && /^\/v1(?:beta)?\/models\/[\w.-]+:(?:streamGenerateContent|generateContent)$/.test(path)) return url;
    return null;
  } catch { return null; }
}

/** Mounted behind remoteStudioAccess. No redirects, no arbitrary URLs, no
 * server-side credential forwarding. Timeouts and disconnects cancel upstream. */
export function registerRemoteLlmProxy(app: Express): void {
  app.post('/api/llm-proxy', async (req, res) => {
    if (process.env.AIC_REMOTE_STUDIO !== '1') return res.status(404).end();
    const input = req.body;
    if (!input || typeof input !== 'object' || Array.isArray(input)) return res.status(400).json({ error: 'Invalid LLM request' });
    const method = typeof input.method === 'string' ? input.method.toUpperCase() : 'POST';
    const url = allowedLlmEndpoint(input.endpoint, method);
    if (!url) return res.status(403).json({ error: 'LLM endpoint or method not allowed' });
    if (method === 'POST' && typeof input.body !== 'string') return res.status(400).json({ error: 'LLM request body must be a string' });
    const headers = new Headers({ 'Content-Type': 'application/json' });
    try {
      for (const [key, value] of Object.entries(input.headers ?? {})) {
        if (headerNames.has(key.toLowerCase()) && typeof value === 'string') headers.set(key, value);
      }
    } catch { return res.status(400).json({ error: 'Invalid provider headers' }); }
    if (active >= maxConcurrent) return res.status(429).json({ error: 'Studio LLM concurrency limit; retry shortly' });
    active++;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8 * 60_000);
    const onClose = () => { if (!res.writableEnded) controller.abort(); };
    res.once('close', onClose);
    try {
      const response = await fetch(url, {
        method, headers, body: method === 'POST' ? input.body : undefined,
        redirect: 'error', signal: controller.signal,
      });
      res.status(response.status);
      res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Accel-Buffering', 'no');
      const retryAfter = response.headers.get('retry-after');
      if (retryAfter) res.setHeader('Retry-After', retryAfter);
      if (!response.body) return res.end();
      res.flushHeaders();
      await pipeline(Readable.fromWeb(response.body as any), res);
    } catch {
      if (!res.headersSent) res.status(controller.signal.aborted ? 504 : 502).json({ error: 'LLM upstream unavailable or timed out' });
      else if (!res.writableEnded) res.destroy();
    } finally {
      active--;
      clearTimeout(timeout);
      res.off('close', onClose);
    }
  });
}
