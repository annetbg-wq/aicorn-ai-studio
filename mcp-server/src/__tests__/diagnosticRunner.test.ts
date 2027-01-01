import { describe, expect, it } from 'vitest';
import { authorizedRunner } from '../diagnosticRunner.js';
describe('diagnostic runner authentication', () => {
  const key = 'x'.repeat(48);
  it('accepts exactly the separate runner credential', () => {
    expect(authorizedRunner('Bearer ' + key, key)).toBe(true);
    expect(authorizedRunner('Bearer ' + 'y'.repeat(48), key)).toBe(false);
    expect(authorizedRunner('Bearer ' + key + 'x', key)).toBe(false);
  });
  it('fails closed for missing, malformed and weak credentials', () => {
    expect(authorizedRunner(undefined, key)).toBe(false);
    expect(authorizedRunner(key, key)).toBe(false);
    expect(authorizedRunner('Bearer short', 'short')).toBe(false);
  });
});
