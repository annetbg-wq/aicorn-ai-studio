import { describe, it, expect, vi } from 'vitest';
import { verifyStudioOperator } from './remote-studio-access';

const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const env = {
  AIC_STUDIO_ADMIN_USER_IDS: id,
  AIC_PROTOTYPE_SUPABASE_URL: 'https://example.supabase.co',
  AIC_PROTOTYPE_SUPABASE_KEY: 'publishable-test',
};
const accepted = () => new Response(JSON.stringify({ id, email_confirmed_at: '2026-01-01' }), { status: 200 });
describe('remote Studio operator authorization', () => {
  it('never trusts missing tokens or missing allowlists', async () => {
    const call = vi.fn();
    expect(await verifyStudioOperator(undefined, env, call)).toBe('unauthenticated');
    expect(await verifyStudioOperator('Bearer x.y.z', { ...env, AIC_STUDIO_ADMIN_USER_IDS: '' }, call)).toBe('unavailable');
    expect(call).not.toHaveBeenCalled();
  });
  it('validates a bearer against Supabase and matches the verified user id', async () => {
    const call = vi.fn(async () => accepted());
    expect(await verifyStudioOperator('Bearer x.y.z', env, call)).toBe('allowed');
    expect(call).toHaveBeenCalledWith(new URL('https://example.supabase.co/auth/v1/user'), expect.objectContaining({
      headers: { apikey: 'publishable-test', Authorization: 'Bearer x.y.z' }, redirect: 'error',
    }));
  });
  it('rejects unrelated or unconfirmed users and forged sessions', async () => {
    const response = (data: object) => vi.fn(async () => new Response(JSON.stringify(data)));
    expect(await verifyStudioOperator('Bearer x.y.z', env, response({ id: 'aaaaaaaa-bbbb-cccc-dddd-ffffffffffff', email_confirmed_at: 'yes' }))).toBe('forbidden');
    expect(await verifyStudioOperator('Bearer x.y.z', env, response({ id }))).toBe('forbidden');
    expect(await verifyStudioOperator('Bearer x.y.z', env, vi.fn(async () => new Response('', { status: 401 })))).toBe('unauthenticated');
    expect(await verifyStudioOperator('Bearer x.y.z', env, vi.fn(async () => new Response('', { status: 500 })))).toBe('unavailable');
  });
});
