import type { RequestHandler } from 'express';

/** Hosted Studio is an operator-only pilot: identity is checked remotely, never
 * inferred from Origin, client-side roles, a preview token or a decoded JWT. */
const HEALTH_PATHS = new Set(['/health', '/api/health', '/api/prototype_durability/health']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StudioIdentity = { id: string; email_confirmed_at?: string | null };

export async function verifyStudioOperator(
  authorization: string | undefined,
  env: NodeJS.ProcessEnv,
  request: typeof fetch = fetch,
): Promise<'allowed' | 'unauthenticated' | 'forbidden' | 'unavailable'> {
  const token = authorization?.match(/^Bearer ([A-Za-z0-9_.-]+)$/i)?.[1];
  if (!token || token.length > 8192) return 'unauthenticated';
  const ids = (env.AIC_STUDIO_ADMIN_USER_IDS ?? '').split(',').map(id => id.trim().toLowerCase()).filter(Boolean);
  const apiKey = env.AIC_PROTOTYPE_SUPABASE_KEY?.trim();
  let endpoint: URL;
  try {
    endpoint = new URL('/auth/v1/user', env.AIC_PROTOTYPE_SUPABASE_URL);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) return 'unavailable';
  } catch { return 'unavailable'; }
  if (!apiKey || !ids.length || ids.some(id => !uuid.test(id))) return 'unavailable';
  try {
    const response = await request(endpoint, {
      headers: { apikey: apiKey, Authorization: `Bearer ${token}` },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401 || response.status === 403) return 'unauthenticated';
    if (!response.ok) return 'unavailable';
    const user = await response.json() as StudioIdentity;
    return uuid.test(user.id ?? '') && user.email_confirmed_at && ids.includes(user.id.toLowerCase())
      ? 'allowed' : 'forbidden';
  } catch { return 'unavailable'; }
}

export function remoteStudioAccess(): RequestHandler {
  return async (req, res, next) => {
    if (process.env.AIC_REMOTE_STUDIO !== '1') return next();
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (read && HEALTH_PATHS.has(req.path)) return next();
    // Iframe navigation has its own unguessable, per-build preview capability;
    // the iframe must never receive a user's Supabase bearer token.
    if (read && /^\/preview\/[\w-]{8,}(?:\/|$)/.test(req.path)) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      return next();
    }
    const result = await verifyStudioOperator(req.get('Authorization'), process.env);
    if (result === 'allowed') return next();
    res.status(result === 'unauthenticated' ? 401 : result === 'forbidden' ? 403 : 503)
      .json({ error: result === 'unavailable' ? 'Studio authentication unavailable' : 'Studio operator authorization required' });
  };
}
