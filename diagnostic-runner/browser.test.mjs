import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILD_ID, permittedURL, matchesPreviewURL, safeChildEnvironment } from './browser.mjs';
test('browser network allowlist only permits local Studio and backend', () => {
  assert(permittedURL('http://127.0.0.1:5183/studio'));
  assert(permittedURL('http://127.0.0.1:3000/api/health'));
  for (const url of ['https://127.0.0.1:5183/', 'http://127.0.0.1:8788/', 'http://127.0.0.1:59999/',
    'https://studio-mcp.bachopus.com/mcp', 'http://169.254.169.254/', 'http://127.0.0.1.evil.test:5183/']) {
    assert(!permittedURL(url), url);
  }
});
test('child processes never inherit runner or Supabase credentials', () => {
  process.env.AIC_DIAGNOSTIC_RUNNER_TOKEN = 'test-secret';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-secret';
  const child = safeChildEnvironment();
  assert.equal(child.AIC_DIAGNOSTIC_RUNNER_TOKEN, undefined);
  assert.equal(child.SUPABASE_SERVICE_ROLE_KEY, undefined);
  delete process.env.AIC_DIAGNOSTIC_RUNNER_TOKEN;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

test('real revision identifiers are accepted, traversal is rejected', () => {
  assert(BUILD_ID.test('rev_1798807551709_gl3mma'));
  assert(BUILD_ID.test('4ae8c871-2866-4af7-82d2-5e0801d83811'));
  assert(!BUILD_ID.test('../etc/passwd'));
});

test('accepts the matching isolated preview on either loopback service, rejects another build and external origin', () => {
  const id = 'rev_1798808730455_ba0iv2';
  assert.equal(matchesPreviewURL('/preview/' + id, id), true);
  assert.equal(matchesPreviewURL('http://127.0.0.1:3000/preview/' + id + '/index.html', id), true);
  assert.equal(matchesPreviewURL('https://example.invalid/preview/' + id, id), false);
  assert.equal(matchesPreviewURL('/preview/' + id + 'x', id), false);
});
