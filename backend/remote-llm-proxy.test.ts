import { describe, expect, it } from 'vitest';
import { allowedLlmEndpoint } from './remote-llm-proxy';
describe('hosted LLM proxy destinations', () => {
  it('allows only supported model and inference endpoints', () => {
    expect(allowedLlmEndpoint('https://openrouter.ai/api/v1/chat/completions', 'POST')).not.toBeNull();
    expect(allowedLlmEndpoint('https://api.anthropic.com/v1/messages', 'POST')).not.toBeNull();
    expect(allowedLlmEndpoint('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', 'POST')).not.toBeNull();
    expect(allowedLlmEndpoint('https://api.groq.com/openai/v1/models', 'GET')).not.toBeNull();
  });
  it('denies suffix tricks, internal addresses, URLs with credentials, arbitrary ports and paths', () => {
    for (const url of [
      'https://notopenrouter.ai/api/v1/chat/completions',
      'http://openrouter.ai/api/v1/chat/completions',
      'https://openrouter.ai.evil.test/api/v1/chat/completions',
      'https://127.0.0.1/v1/chat/completions',
      'https://u:p@openrouter.ai/api/v1/chat/completions',
      'https://openrouter.ai:444/api/v1/chat/completions',
      'https://openrouter.ai/api/v1/keys',
    ]) expect(allowedLlmEndpoint(url, 'POST')).toBeNull();
    expect(allowedLlmEndpoint('https://api.openai.com/v1/models', 'DELETE')).toBeNull();
  });
});
