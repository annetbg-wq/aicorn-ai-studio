/** Only requests to the configured Studio API receive the user's Supabase JWT.
 * Local Vite/Express development and test canaries keep their existing transport. */
export function studioBackendUrl(input: string): string {
  const configured = String(import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return input;
  const base = new URL(configured);
  if (base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('Invalid Studio backend URL');
  const target = new URL(input, base);
  if (target.origin !== base.origin) throw new Error('Studio backend origin mismatch');
  return target.toString();
}

export async function studioBackendFetch(input: string, init?: RequestInit): Promise<Response> {
  const configured = String(import.meta.env.VITE_API_URL || '').trim();
  if (!configured) return fetch(input, init);
  const url = studioBackendUrl(input);
  const target = new URL(url);
  if (target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname)) return fetch(url, init);
  if (target.protocol !== 'https:') throw new Error('Hosted Studio backend requires HTTPS');
  const { supabase } = await import('../lib/supabase');
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) throw new Error('Sign in to Studio before using the backend');
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...init, headers, redirect: 'error', credentials: 'omit' });
}
