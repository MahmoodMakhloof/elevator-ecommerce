/**
 * Provider-agnostic configuration of the chat LLM (any OpenAI-compatible
 * `/chat/completions` endpoint: OpenRouter, OpenAI, a self-hosted gateway).
 *
 * Names (docs/OPERATIONS.md «Assistant LLM»):
 *   LLM_API_KEY      the key. Falls back to OPENAI_API_KEY.
 *   LLM_API_URL      the endpoint. Falls back to OPENAI_API_URL; when neither is
 *                    set it is OpenRouter for an OpenRouter key (`sk-or-…`) and
 *                    OpenAI otherwise.
 *   LLM_MODEL        the tool-calling chat model. Falls back to OPENAI_MODEL;
 *                    default on OpenRouter: Muse Ember 1.1.
 *   LLM_VISION_MODEL used for a turn that carries a photo, when LLM_MODEL cannot
 *                    read one (the default model can).
 *   LLM_SUMMARY_MODEL the conversation summarizer. Falls back to OPENAI_SUMMARY_MODEL.
 *   LLM_MAX_TOKENS   reply cap per call (default 900; a model that thinks first gets room for that on top).
 *   LLM_TIMEOUT_MS   per-call timeout (default 30000).
 *
 * Pure: reads a getter, never process.env directly (spec: llm-config.spec.ts).
 * Keys are never logged or returned anywhere but the Authorization header.
 */

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
/** Muse Ember 1.1 (Meta) on OpenRouter: calls tools, reads photos, and costs less per message than the Qwen model it replaced (docs/OPERATIONS.md). */
export const OPENROUTER_DEFAULT_MODEL = 'meta/muse-ember-1.1';
/**
 * OpenRouter: answers when the chosen model is refused, unknown, down or says nothing, so a wrong LLM_MODEL
 * never silences the assistant. Of another maker, so one outage does not take both; it reads photos too.
 */
export const OPENROUTER_SPARE_MODEL = 'openai/gpt-6-luna';
export const OPENAI_DEFAULT_MODEL = 'gpt-4o-mini';
/** Sent to OpenRouter so usage is attributed to Montra (https://openrouter.ai/docs/api-reference/overview#headers). */
export const OPENROUTER_REFERER = 'https://montralift.com';
export const OPENROUTER_TITLE = 'Montra';

export const DEFAULT_MAX_TOKENS = 900;
export const DEFAULT_TIMEOUT_MS = 30_000;
/** A model's thinking is paid from max_tokens: this much is added so the answer still fits. */
export const THINKING_ROOM_TOKENS = 2_400;

export interface LlmConfig {
  provider: 'openrouter' | 'openai-compatible';
  apiKey: string;
  apiUrl: string;
  model: string;
  /** null: use `model` for photos too. */
  visionModel: string | null;
  summaryModel: string | null;
  maxTokens: number;
  timeoutMs: number;
  /** Extra headers besides Authorization / Content-Type. */
  extraHeaders: Record<string, string>;
}

type Getter = (key: string) => string | undefined | null;

const first = (get: Getter, ...keys: string[]): string => {
  for (const k of keys) {
    const v = get(k);
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
};

const intIn = (raw: string, def: number, min: number, max: number): number => {
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : def;
};

export function isOpenRouter(apiKey: string, apiUrl: string): boolean {
  return apiKey.startsWith('sk-or-') || /(^|\/\/|\.)openrouter\.ai(\/|$)/i.test(apiUrl);
}

/** Throws when no key is configured (the assistant cannot start without one). */
export function resolveLlmConfig(get: Getter): LlmConfig {
  const apiKey = first(get, 'LLM_API_KEY', 'OPENAI_API_KEY');
  if (!apiKey) throw new Error('LLM_API_KEY (or OPENAI_API_KEY) is required');
  const explicitUrl = first(get, 'LLM_API_URL', 'OPENAI_API_URL');
  const openRouter = isOpenRouter(apiKey, explicitUrl);
  const apiUrl = explicitUrl || (openRouter ? OPENROUTER_URL : OPENAI_URL);
  const model = first(get, 'LLM_MODEL', 'OPENAI_MODEL') || (openRouter ? OPENROUTER_DEFAULT_MODEL : OPENAI_DEFAULT_MODEL);
  return {
    provider: openRouter ? 'openrouter' : 'openai-compatible',
    apiKey,
    apiUrl,
    model,
    visionModel: first(get, 'LLM_VISION_MODEL') || null,
    summaryModel: first(get, 'LLM_SUMMARY_MODEL', 'OPENAI_SUMMARY_MODEL') || null,
    maxTokens: intIn(first(get, 'LLM_MAX_TOKENS'), DEFAULT_MAX_TOKENS, 64, 8192),
    timeoutMs: intIn(first(get, 'LLM_TIMEOUT_MS'), DEFAULT_TIMEOUT_MS, 2_000, 120_000),
    extraHeaders: openRouter ? { 'HTTP-Referer': OPENROUTER_REFERER, 'X-Title': OPENROUTER_TITLE } : {},
  };
}

/** The request headers (the key only ever goes here). */
export function llmHeaders(cfg: Pick<LlmConfig, 'apiKey' | 'extraHeaders'>): Record<string, string> {
  return { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json', ...cfg.extraHeaders };
}

/**
 * What a model family needs besides the messages (unknown families get only the cap):
 *  - Qwen: sampled at its default it drops Chinese words into Arabic sentences.
 *  - Muse, Gemini 3+ and GPT-5+ think before they answer: a short thought is enough for a sales chat
 *    (Muse left alone thinks at its longest). Muse also takes a lower temperature, for the same reason
 *    as Qwen; the other two are left at theirs.
 */
export function requestParams(model: string, maxTokens: number): Record<string, unknown> {
  const m = model.toLowerCase();
  if (m.startsWith('qwen/')) return { max_tokens: maxTokens, temperature: 0.3, top_p: 0.8 };
  const muse = m.startsWith('meta/muse-');
  const gemini = /^google\/gemini-(?![12][.-])/.test(m);
  if (muse || gemini || /^openai\/gpt-[5-9]/.test(m)) {
    return {
      max_tokens: maxTokens + THINKING_ROOM_TOKENS,
      reasoning: { effort: gemini && m.includes('flash-lite') ? 'minimal' : 'low' },
      ...(muse ? { temperature: 0.6, top_p: 0.9 } : {}),
    };
  }
  return { max_tokens: maxTokens };
}

/** The model that takes over when `model` failed with this status (undefined: no answer at all); null when nothing would help. */
export function spareModelFor(cfg: Pick<LlmConfig, 'provider'>, model: string, status?: number): string | null {
  // 401 is the key, not the model.
  if (cfg.provider !== 'openrouter' || status === 401) return null;
  return model === OPENROUTER_SPARE_MODEL ? OPENROUTER_DEFAULT_MODEL : OPENROUTER_SPARE_MODEL;
}

/** The model for one call: an explicit override, the vision model for a photo turn, else the default. */
export function modelFor(cfg: Pick<LlmConfig, 'model' | 'visionModel'>, opts: { override?: string; hasImage?: boolean }): string {
  if (opts.override) return opts.override;
  if (opts.hasImage && cfg.visionModel) return cfg.visionModel;
  return cfg.model;
}
