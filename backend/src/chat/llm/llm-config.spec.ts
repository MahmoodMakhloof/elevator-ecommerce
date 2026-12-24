import {
  OPENAI_URL,
  OPENROUTER_DEFAULT_MODEL,
  OPENROUTER_SPARE_MODEL,
  OPENROUTER_URL,
  isOpenRouter,
  llmHeaders,
  modelFor,
  requestParams,
  resolveLlmConfig,
  spareModelFor,
} from './llm-config';

const env = (vars: Record<string, string>) => (k: string) => vars[k];

describe('resolveLlmConfig', () => {
  it('requires a key', () => {
    expect(() => resolveLlmConfig(env({}))).toThrow('LLM_API_KEY (or OPENAI_API_KEY) is required');
  });

  it('defaults to OpenRouter + Muse Ember, which reads photos itself, for an OpenRouter key', () => {
    const cfg = resolveLlmConfig(env({ LLM_API_KEY: 'sk-or-v1-placeholder' }));
    expect(cfg.provider).toBe('openrouter');
    expect(cfg.apiUrl).toBe(OPENROUTER_URL);
    expect(cfg.model).toBe(OPENROUTER_DEFAULT_MODEL);
    expect(cfg.model).toBe('meta/muse-ember-1.1');
    expect(cfg.visionModel).toBeNull();
    expect(cfg.extraHeaders).toEqual({ 'HTTP-Referer': 'https://montralift.com', 'X-Title': 'Montra' });
  });

  it('treats an explicit openrouter.ai URL as OpenRouter whatever the key looks like', () => {
    const cfg = resolveLlmConfig(env({ LLM_API_KEY: 'k', LLM_API_URL: 'https://openrouter.ai/api/v1/chat/completions' }));
    expect(cfg.provider).toBe('openrouter');
    expect(cfg.extraHeaders['X-Title']).toBe('Montra');
  });

  it('keeps the OPENAI_* names as fallbacks (existing deployments keep working)', () => {
    const cfg = resolveLlmConfig(env({ OPENAI_API_KEY: 'sk-test', OPENAI_MODEL: 'gpt-4o-mini', OPENAI_SUMMARY_MODEL: 'small' }));
    expect(cfg.provider).toBe('openai-compatible');
    expect(cfg.apiUrl).toBe(OPENAI_URL);
    expect(cfg.model).toBe('gpt-4o-mini');
    expect(cfg.summaryModel).toBe('small');
    expect(cfg.visionModel).toBeNull();
    expect(cfg.extraHeaders).toEqual({});
  });

  it('LLM_* wins over OPENAI_*', () => {
    const cfg = resolveLlmConfig(
      env({ LLM_API_KEY: 'sk-or-a', OPENAI_API_KEY: 'sk-b', LLM_MODEL: 'qwen/qwen-2.5-72b-instruct', OPENAI_MODEL: 'gpt-4o-mini' }),
    );
    expect(cfg.apiKey).toBe('sk-or-a');
    expect(cfg.model).toBe('qwen/qwen-2.5-72b-instruct');
    // One that cannot read photos needs LLM_VISION_MODEL next to it.
    expect(cfg.visionModel).toBeNull();
    expect(resolveLlmConfig(env({ LLM_API_KEY: 'sk-or-a', LLM_VISION_MODEL: 'qwen/qwen3-vl-30b-a3b-instruct' })).visionModel).toBe('qwen/qwen3-vl-30b-a3b-instruct');
  });

  it('bounds the token cap and timeout', () => {
    expect(resolveLlmConfig(env({ LLM_API_KEY: 'k', LLM_MAX_TOKENS: '999999', LLM_TIMEOUT_MS: '5' })).maxTokens).toBe(900);
    const cfg = resolveLlmConfig(env({ LLM_API_KEY: 'k', LLM_MAX_TOKENS: '400', LLM_TIMEOUT_MS: '15000' }));
    expect(cfg.maxTokens).toBe(400);
    expect(cfg.timeoutMs).toBe(15000);
  });
});

describe('llm helpers', () => {
  it('isOpenRouter: key prefix or host', () => {
    expect(isOpenRouter('sk-or-v1-x', '')).toBe(true);
    expect(isOpenRouter('sk-x', 'https://api.openai.com/v1/chat/completions')).toBe(false);
    expect(isOpenRouter('x', 'https://evil.example/openrouter.ai')).toBe(false);
  });

  it('llmHeaders puts the key only in Authorization', () => {
    const h = llmHeaders({ apiKey: 'secret', extraHeaders: { 'X-Title': 'Montra' } });
    expect(h).toEqual({ Authorization: 'Bearer secret', 'Content-Type': 'application/json', 'X-Title': 'Montra' });
  });

  it('modelFor: override > vision (photo) > default', () => {
    const cfg = { model: 'm', visionModel: 'v' };
    expect(modelFor(cfg, {})).toBe('m');
    expect(modelFor(cfg, { hasImage: true })).toBe('v');
    expect(modelFor(cfg, { hasImage: true, override: 'o' })).toBe('o');
    expect(modelFor({ model: 'm', visionModel: null }, { hasImage: true })).toBe('m');
  });

  it('requestParams: only what the family needs', () => {
    expect(requestParams('qwen/qwen3-30b-a3b-instruct-2507', 900)).toEqual({ max_tokens: 900, temperature: 0.3, top_p: 0.8 });
    for (const m of ['google/gemini-3.8-flash', 'google/gemini-helium', 'google/gemini-4-carbon', 'openai/gpt-5-mini', 'openai/gpt-6-luna']) {
      expect(requestParams(m, 900)).toEqual({ max_tokens: 3300, reasoning: { effort: 'low' } });
    }
    expect(requestParams('google/gemini-3.5-flash-lite', 900)).toEqual({ max_tokens: 3300, reasoning: { effort: 'minimal' } });
    // Left alone, Muse thinks at its longest.
    for (const m of ['meta/muse-ember-1.1', 'meta/muse-spark-1.3']) {
      expect(requestParams(m, 900)).toEqual({ max_tokens: 3300, reasoning: { effort: 'low' }, temperature: 0.6, top_p: 0.9 });
    }
    for (const m of ['google/gemini-2.5-flash', 'anthropic/claude-haiku-5.5', 'openai/gpt-4o-mini', 'gpt-4o-mini']) {
      expect(requestParams(m, 900)).toEqual({ max_tokens: 900 });
    }
  });

  it('spareModelFor: a model of another maker on OpenRouter, never for a bad key', () => {
    const or = { provider: 'openrouter' as const };
    expect(spareModelFor(or, OPENROUTER_DEFAULT_MODEL, 503)).toBe(OPENROUTER_SPARE_MODEL);
    expect(OPENROUTER_SPARE_MODEL.split('/')[0]).not.toBe(OPENROUTER_DEFAULT_MODEL.split('/')[0]);
    expect(spareModelFor(or, 'google/gemini-3.8-flash')).toBe(OPENROUTER_SPARE_MODEL);
    expect(spareModelFor(or, OPENROUTER_SPARE_MODEL, 503)).toBe(OPENROUTER_DEFAULT_MODEL);
    expect(spareModelFor(or, OPENROUTER_DEFAULT_MODEL, 401)).toBeNull();
    expect(spareModelFor({ provider: 'openai-compatible' }, 'gpt-4o-mini', 503)).toBeNull();
  });
});
