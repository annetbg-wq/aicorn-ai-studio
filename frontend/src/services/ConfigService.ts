import { studioBackendFetch } from './StudioBackend';
// ── Public types ─────────────────────────────────────────────────────────────

/**
 * Describes where a resolved model ID came from.
 *
 * Diagnostic-only — does not affect routing behaviour.
 *
 * Values:
 *   user_set              — explicitly saved by the user via the Settings UI
 *   backend_runtime_saved — seeded from backend/agent-config.runtime.json, which is
 *                           written only when the user saves Settings (explicit save)
 *   backend_factory_template — read from backend/agent-config.json (factory defaults);
 *                           NEVER used as route authority; blocks route construction
 *   backend_file_seed     — legacy: written before runtime/factory distinction existed;
 *                           treated as backend_factory_template (blocks route construction)
 *   localStorage_unknown  — found in localStorage with no source marker
 *                           (written before this tracking was added, or externally)
 *   primary_fallback      — slot config absent; primary agent modelId used
 *   engine_model          — ENGINE_MODEL_ID localStorage key used
 *   selected_model        — global SELECTED_MODEL localStorage key used
 *   no_model_configured   — no model found in any position; route will throw
 */
export type AgentConfigAuthority =
  | 'user_set'
  | 'backend_runtime_saved'
  | 'backend_factory_template'
  | 'backend_file_seed'
  | 'localStorage_unknown'
  | 'primary_fallback'
  | 'engine_model'
  | 'selected_model'
  | 'no_model_configured';

import { supabase } from '../lib/supabase';
import {
  normalizeAppLanguage,
  type SupportedAppLanguage,
} from '../shared/appLanguage';

export {
  SUPPORTED_APP_LANGUAGES,
  normalizeAppLanguage,
} from '../shared/appLanguage';
export type { SupportedAppLanguage } from '../shared/appLanguage';

export type ApiProvider = 'openrouter' | 'anthropic' | 'openai' | 'google' | 'deepseek' | 'mistral' | 'groq';

export type AgentSlot = 'primary' | 'fix' | 'spec' | 'build' | 'qa' | 'chat';

export interface AgentConfig {
  provider:           ApiProvider;
  modelId:            string;
  // Fallback 1 — same OpenRouter, reserve model
  fallback1ModelId?:  string;
  fallback1Provider?: string;
  // Fallback 2 — native API (endpoint only — key comes from global PROVIDER_KEYS)
  fallback2Provider?: string;   // label from NATIVE_PROVIDERS (e.g. 'Anthropic', 'Custom...')
  fallback2ModelId?:  string;
  fallback2BaseUrl?:  string;
  // Per-stage max token overrides (loaded from backend/agent-config.json)
  maxTokens?:         Record<string, number>;
}

const DEFAULT_GENERAL_MODEL_ID = 'openai/gpt-4o-mini';
const DEFAULT_BUILD_MODEL_ID = 'xiaomi/mimo-v2-pro';

const AGENT_DEFAULTS: Record<string, AgentConfig> = {
  agent_primary: { provider: 'openrouter', modelId: DEFAULT_GENERAL_MODEL_ID },
  agent_fix:     { provider: 'openrouter', modelId: DEFAULT_GENERAL_MODEL_ID },
  agent_spec:    { provider: 'openrouter', modelId: DEFAULT_GENERAL_MODEL_ID },
  agent_build:   { provider: 'openrouter', modelId: DEFAULT_BUILD_MODEL_ID },
  agent_qa:      { provider: 'openrouter', modelId: DEFAULT_GENERAL_MODEL_ID },
};

/**
 * ConfigService — synchronous, immediate-write config persistence.
 *
 * All writes go to localStorage the instant a value is set (no batched
 * useEffect gap). This makes HMR and rapid page refreshes safe: any setter
 * call guarantees the value survives a reload.
 *
 * Covers every "config" field in useStudio that was previously relying on
 * a deferred useEffect to reach localStorage.
 */

// ── Key registry ─────────────────────────────────────────────────────────────

const K = {
  API_KEY:        'OPENROUTER_API_KEY',
  MODEL:          'SELECTED_MODEL',
  THEME:          'APP_THEME',
  LANGUAGE:       'APP_LANGUAGE',
  AUTO_ROUTE:     'AUTO_ROUTE',
  FULL_CONTEXT:   'FULL_CONTEXT_MODE',
  // ── Background Engine (isolated from chat) ─────────────────────────────
  ENGINE_API_KEY:        'ENGINE_API_KEY',
  ENGINE_MODEL:          'ENGINE_MODEL_ID',
  // ── Agent models ────────────────────────────────────────────────────────
  AGENT_PRIMARY_MODEL:   'AGENT_PRIMARY_MODEL',
  AGENT_FIX_MODEL:       'AGENT_FIX_MODEL',
  // ── Mobile Publishing ────────────────────────────────────────────────
  EAS_TOKEN:          'EAS_TOKEN',
  ASC_ISSUER_ID:      'ASC_ISSUER_ID',
  ASC_KEY_ID:         'ASC_KEY_ID',
  ASC_PRIVATE_KEY:    'ASC_PRIVATE_KEY',
  GOOGLE_SERVICE_ACC: 'GOOGLE_SERVICE_ACCOUNT',
} as const;

/** Maps provider ID → localStorage key */
const PROVIDER_KEYS: Record<string, string> = {
  openrouter: 'OPENROUTER_API_KEY',
  anthropic:  'ANTHROPIC_API_KEY',
  openai:     'OPENAI_API_KEY',
  google:     'GOOGLE_API_KEY',
  mistral:    'MISTRAL_API_KEY',
  deepseek:   'DEEPSEEK_API_KEY',
  groq:       'GROQ_API_KEY',
};

/**
 * Maps NATIVE_PROVIDERS labels (e.g., 'Anthropic') → provider key IDs
 * Used when resolving fallback2Provider for API key lookup.
 */
const LABEL_TO_PROVIDER: Record<string, string> = {
  'Anthropic': 'anthropic',
  'OpenAI':    'openai',
  'Google':    'google',
  'DeepSeek':  'deepseek',
  'Mistral':   'mistral',
  'Groq':      'groq',
};

/**
 * Companion localStorage key suffix that records whether an agent config slot was
 * explicitly saved by the user or seeded from backend/agent-config.json at startup.
 *
 * Written as:  AGENT_CONFIG_agent_build__source = 'user_set' | 'backend_file_seed'
 *
 * Diagnostic-only — never affects routing logic.
 */
const AGENT_CONFIG_SOURCE_SUFFIX = '__source';

/** Maps AgentSlot to the localStorage agent config key. */
const SLOT_TO_AGENT_KEY: Record<AgentSlot, string | null> = {
  primary: 'agent_primary',
  fix:     'agent_fix',
  spec:    'agent_spec',
  build:   'agent_build',
  qa:      'agent_qa',
  chat:    null,   // no dedicated chat agent — falls straight to primary
};

// ── Helpers ──────────────────────────────────────────────────────────────────

type StoredAgentConfigRecord = Record<string, unknown>;

function getStoredAgentConfig(agentId: string): StoredAgentConfigRecord | null {
  const raw = get(`AGENT_CONFIG_${agentId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredAgentConfigRecord;
  } catch {
    return null;
  }
}

function getStoredAgentProvider(agentId: string): ApiProvider {
  const raw = getStoredAgentConfig(agentId);
  const provider = raw?.provider;
  return typeof provider === 'string'
    ? (provider as ApiProvider)
    : (AGENT_DEFAULTS[agentId]?.provider ?? 'openrouter');
}

function getLegacyInlineAgentKey(agentId: string): string {
  const raw = getStoredAgentConfig(agentId);
  const apiKey = raw?.apiKey;
  return typeof apiKey === 'string' ? apiKey.trim() : '';
}

function get(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function set(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* storage full / blocked */ }
}

// ── Overflow budget constant ──────────────────────────────────────────────────
// Pre-authorised safety buffer: hard limit sent to API = soft limit × (1 + OVERFLOW_FACTOR).
// 30% covers ~95% of natural over-budget cases for code generation without wasting money.
const OVERFLOW_FACTOR = 0.30;

// ── Service ──────────────────────────────────────────────────────────────────

export const ConfigService = {

  // ── OpenRouter API Key ────────────────────────────────────────────────────

  getApiKey(): string        { return get(K.API_KEY) ?? import.meta.env.VITE_OPENROUTER_API_KEY ?? ''; },
  setApiKey(v: string): void {
    set(K.API_KEY, v);
    if (v.trim()) void this.saveKeyToCloud(K.API_KEY, v);
    if (v.trim()) void this.saveProviderKey('openrouter', v);
  },

  // ── AI Model ─────────────────────────────────────────────────────────────

  getModel(): string         { return this.resolveModel('chat'); },
  setModel(_v: string): void { console.warn('[ConfigService] setModel deprecated, use setAgentConfig'); },

  // ── UI Theme ─────────────────────────────────────────────────────────────

  getTheme(): 'dark' | 'medium' | 'light' {
    const v = get(K.THEME);
    return (v === 'dark' || v === 'medium' || v === 'light') ? v : 'dark';
  },
  setTheme(v: string): void { set(K.THEME, v); },

  // ── Interface Language ────────────────────────────────────────────────────

  getLanguage(): string {
    const saved = get(K.LANGUAGE);
    if (saved) return normalizeAppLanguage(saved);
    return normalizeAppLanguage(typeof navigator !== 'undefined' ? navigator.language : null);
  },
  setLanguage(v: string): void { set(K.LANGUAGE, normalizeAppLanguage(v)); },

  // ── Auto-Route ────────────────────────────────────────────────────────────

  getAutoRoute(): boolean        { return get(K.AUTO_ROUTE) === 'true'; },
  setAutoRoute(v: boolean): void { set(K.AUTO_ROUTE, String(v)); },

  // ── Full Context Mode ─────────────────────────────────────────────────────

  /** Default true — returns false only if explicitly set to 'false'. */
  getFullContext(): boolean        { return get(K.FULL_CONTEXT) !== 'false'; },
  setFullContext(v: boolean): void { set(K.FULL_CONTEXT, String(v)); },

  // ── Background Engine config (ISOLATED from chat API key / model) ─────────
  //
  //   engineApiKey  — can be the same key or a dedicated key.
  //                   Empty = heuristic-only mode (no OpenRouter call).
  //   engineModelId — the model used exclusively for geometry validation.
  //                   Defaults to the Build Agent model when ENGINE_MODEL
  //                   is not explicitly set. Never uses the chat model.

  getEngineApiKey(): string          { return get(K.ENGINE_API_KEY) ?? ''; },
  setEngineApiKey(v: string): void   { set(K.ENGINE_API_KEY, v); },

  getEngineModel(): string           { return get(K.ENGINE_MODEL) || ConfigService.resolveModel('build'); },
  setEngineModel(v: string): void    { set(K.ENGINE_MODEL, v); },

  // ── Agent models ─────────────────────────────────────────────────────────

  getAgentPrimaryModel(): string          { return get(K.AGENT_PRIMARY_MODEL) ?? ''; },
  setAgentPrimaryModel(v: string): void   { set(K.AGENT_PRIMARY_MODEL, v); },

  getAgentFixModel(): string              { return get(K.AGENT_FIX_MODEL) ?? ''; },
  setAgentFixModel(v: string): void       { set(K.AGENT_FIX_MODEL, v); },

  // ── Global Provider API Keys ────────────────────────────────────────────

  /**
   * Generic getter — reads the localStorage key for the given provider ID.
   * provider: 'openrouter' | 'anthropic' | 'openai' | 'google' | 'mistral' | 'deepseek' | 'groq'
   */
  getProviderKey(provider: string): string {
    const storageKey = PROVIDER_KEYS[provider];
    if (!storageKey) return '';
    return get(storageKey) ?? '';
  },

  /** Generic setter — writes the given key for the provider. */
  setProviderKey(provider: string, value: string): void {
    const storageKey = PROVIDER_KEYS[provider];
    if (!storageKey) return;
    set(storageKey, value);
    if (value.trim()) void this.saveKeyToCloud(storageKey, value);
    if (value.trim()) void this.saveProviderKey(provider, value);
  },

  /**
   * Returns the API key for a given agent slot by looking up the agent's
   * configured provider and reading the corresponding global provider key.
   */
  getKeyForAgent(agentSlot: AgentSlot): string {
    const agentKey = SLOT_TO_AGENT_KEY[agentSlot];
    if (!agentKey) return this.getProviderKey('openrouter');
    const legacyInlineKey = getLegacyInlineAgentKey(agentKey);
    if (legacyInlineKey) return legacyInlineKey;

    const provider = getStoredAgentProvider(agentKey);
    return provider === 'openrouter'
      ? (this.getProviderKey(provider) || this.getApiKey())
      : this.getProviderKey(provider);
  },

  getKeyResolutionForAgent(agentSlot: AgentSlot): {
    agentKey: string | null;
    provider: ApiProvider;
    key: string;
    keySource: string;
    usesLegacyInlineKey: boolean;
  } {
    const agentKey = SLOT_TO_AGENT_KEY[agentSlot];
    if (!agentKey) {
      const key = this.getProviderKey('openrouter') || this.getApiKey();
      return {
        agentKey: null,
        provider: 'openrouter',
        key,
        keySource: 'global.openrouter',
        usesLegacyInlineKey: false,
      };
    }

    const provider = getStoredAgentProvider(agentKey);
    const legacyInlineKey = getLegacyInlineAgentKey(agentKey);
    if (legacyInlineKey) {
      return {
        agentKey,
        provider,
        key: legacyInlineKey,
        keySource: `${agentKey}.${provider} (legacy-inline-apiKey)`,
        usesLegacyInlineKey: true,
      };
    }

    const providerKey = provider === 'openrouter'
      ? (this.getProviderKey(provider) || this.getApiKey())
      : this.getProviderKey(provider);

    return {
      agentKey,
      provider,
      key: providerKey,
      keySource: `${agentKey}.${provider}`,
      usesLegacyInlineKey: false,
    };
  },

  /**
   * Resolves an API key from a NATIVE_PROVIDERS label (e.g., 'Anthropic').
   * Used for fallback2Provider resolution in Orchestrator.
   */
  getProviderKeyByLabel(label: string): string {
    const provider = LABEL_TO_PROVIDER[label];
    if (!provider) return '';
    return this.getProviderKey(provider);
  },

  // ── Named provider shortcuts (backward compat) ─────────────────────────

  getGoogleApiKey(): string            { return this.getProviderKey('google') || (import.meta.env.VITE_GOOGLE_API_KEY ?? ''); },
  setGoogleApiKey(v: string): void     { this.setProviderKey('google', v); },

  getAnthropicApiKey(): string         { return this.getProviderKey('anthropic') || (import.meta.env.VITE_ANTHROPIC_API_KEY ?? ''); },
  setAnthropicApiKey(v: string): void  { this.setProviderKey('anthropic', v); },

  getOpenAIApiKey(): string            { return this.getProviderKey('openai') || (import.meta.env.VITE_OPENAI_API_KEY ?? ''); },
  setOpenAIApiKey(v: string): void     { this.setProviderKey('openai', v); },

  getDeepSeekApiKey(): string          { return this.getProviderKey('deepseek') || (import.meta.env.VITE_DEEPSEEK_API_KEY ?? ''); },
  setDeepSeekApiKey(v: string): void   { this.setProviderKey('deepseek', v); },

  getMistralApiKey(): string           { return this.getProviderKey('mistral') || (import.meta.env.VITE_MISTRAL_API_KEY ?? ''); },
  setMistralApiKey(v: string): void    { this.setProviderKey('mistral', v); },

  getGroqApiKey(): string              { return this.getProviderKey('groq') || (import.meta.env.VITE_GROQ_API_KEY ?? ''); },
  setGroqApiKey(v: string): void       { this.setProviderKey('groq', v); },

  // ── Deploy tokens ─────────────────────────────────────────────────────────

  getNetlifyToken(): string            { return get('netlify_token') ?? ''; },
  setNetlifyToken(v: string): void     { set('netlify_token', v); },

  getVercelToken(): string             { return get('vercel_token') ?? ''; },
  setVercelToken(v: string): void      { set('vercel_token', v); },

  // ── Mobile Publishing tokens ──────────────────────────────────────────

  getEASToken(): string              { return get(K.EAS_TOKEN) ?? ''; },
  setEASToken(v: string): void       { set(K.EAS_TOKEN, v); },

  getASCIssuerId(): string           { return get(K.ASC_ISSUER_ID) ?? ''; },
  setASCIssuerId(v: string): void    { set(K.ASC_ISSUER_ID, v); },

  getASCKeyId(): string              { return get(K.ASC_KEY_ID) ?? ''; },
  setASCKeyId(v: string): void       { set(K.ASC_KEY_ID, v); },

  getASCPrivateKey(): string         { return get(K.ASC_PRIVATE_KEY) ?? ''; },
  setASCPrivateKey(v: string): void  { set(K.ASC_PRIVATE_KEY, v); },

  getGoogleServiceAccount(): string          { return get(K.GOOGLE_SERVICE_ACC) ?? ''; },
  setGoogleServiceAccount(v: string): void   { set(K.GOOGLE_SERVICE_ACC, v); },

  // ── Unified model resolver ────────────────────────────────────────────────
  //
  //   Resolution chain (first non-empty value wins):
  //     a) agentConfigs[slot].modelId  (from localStorage AGENT_CONFIG_agent_*)
  //     b) agentConfigs.primary.modelId
  //     c) ENGINE_MODEL_ID from localStorage
  //     d) empty string

  resolveModel(slot: AgentSlot): string {
    const agentKey = SLOT_TO_AGENT_KEY[slot];

    // a) slot-specific stored config (user-set via Settings UI)
    if (agentKey) {
      const raw = get(`AGENT_CONFIG_${agentKey}`);
      if (raw) {
        try {
          const cfg = JSON.parse(raw);
          if (typeof cfg?.modelId === 'string' && cfg.modelId.trim()) return cfg.modelId;
        } catch { /* ignore */ }
      }
    }

    // b) primary agent stored config
    const primaryRaw = get('AGENT_CONFIG_agent_primary');
    if (primaryRaw) {
      try { const cfg = JSON.parse(primaryRaw); if (cfg?.modelId) return cfg.modelId; } catch { /* ignore */ }
    }

    // c) ENGINE_MODEL_ID
    const engineModel = get(K.ENGINE_MODEL);
    if (engineModel) return engineModel;

    // d) globally selected model (SELECTED_MODEL — set via UI model picker)
    const selectedModel = get(K.MODEL);
    if (selectedModel) return selectedModel;

    // No model configured by the user yet — return empty string.
    // Callers must handle '' and prompt the user to configure a model in Settings.
    return '';
  },

  /**
   * Same resolution chain as resolveModel() but also returns the authority
   * (provenance) of the resolved model ID.
   *
   * Diagnostic-only — does not change routing behaviour.
   */
  resolveModelWithAuthority(slot: AgentSlot): { modelId: string; authority: AgentConfigAuthority } {
    const agentKey = SLOT_TO_AGENT_KEY[slot];

    // a) slot-specific stored config
    if (agentKey) {
      const raw = get(`AGENT_CONFIG_${agentKey}`);
      if (raw) {
        try {
          const cfg = JSON.parse(raw);
          if (typeof cfg?.modelId === 'string' && cfg.modelId.trim()) {
            const sourceMarker = get(`AGENT_CONFIG_${agentKey}${AGENT_CONFIG_SOURCE_SUFFIX}`);
            const authority: AgentConfigAuthority =
              sourceMarker === 'user_set'                  ? 'user_set' :
              sourceMarker === 'backend_runtime_saved'     ? 'backend_runtime_saved' :
              // legacy 'backend_file_seed' and new 'backend_factory_template' both mean factory
              sourceMarker === 'backend_file_seed'         ? 'backend_factory_template' :
              sourceMarker === 'backend_factory_template'  ? 'backend_factory_template' :
                                                             'localStorage_unknown';
            return { modelId: cfg.modelId, authority };
          }
        } catch { /* ignore */ }
      }
    }

    // b) primary agent stored config
    const primaryRaw = get('AGENT_CONFIG_agent_primary');
    if (primaryRaw) {
      try {
        const cfg = JSON.parse(primaryRaw);
        if (cfg?.modelId) return { modelId: cfg.modelId as string, authority: 'primary_fallback' };
      } catch { /* ignore */ }
    }

    // c) ENGINE_MODEL_ID
    const engineModel = get(K.ENGINE_MODEL);
    if (engineModel) return { modelId: engineModel, authority: 'engine_model' };

    // d) globally selected model
    const selectedModel = get(K.MODEL);
    if (selectedModel) return { modelId: selectedModel, authority: 'selected_model' };

    return { modelId: '', authority: 'no_model_configured' };
  },

  getAgentConfig(agentId: string): AgentConfig {
    const raw = get(`AGENT_CONFIG_${agentId}`);
    // No model defaults — only provider fallback so the slot is always usable.
    const def: AgentConfig = { provider: (AGENT_DEFAULTS[agentId]?.provider ?? 'openrouter'), modelId: '' };

    if (!raw) return { ...def };

    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(raw) as Record<string, unknown>; } catch { return { ...def }; }
    const returnParsed: Record<string, unknown> = { ...parsed };

    // ── Migration: move legacy apiKey → global PROVIDER_KEYS ────────────────
    if (parsed['apiKey'] && typeof parsed['apiKey'] === 'string') {
      const provider = (parsed['provider'] as string | undefined) ?? 'openrouter';
      const storageKey = PROVIDER_KEYS[provider] ?? PROVIDER_KEYS['openrouter'];
      if (storageKey && !get(storageKey)?.trim()) {
        const legacyKey = parsed['apiKey'].trim();
        if (legacyKey) {
          set(storageKey, legacyKey);
        }
        delete parsed['apiKey'];
        // Persist cleaned config only when the legacy key was safely promoted.
        set(`AGENT_CONFIG_${agentId}`, JSON.stringify(parsed));
      }
      delete returnParsed['apiKey'];
    }

    // ── Migration: move legacy fallback2ApiKey → global PROVIDER_KEYS ───────
    if (parsed['fallback2ApiKey'] && typeof parsed['fallback2ApiKey'] === 'string') {
      const f2Label = parsed['fallback2Provider'] as string | undefined;
      const mappedProvider = f2Label ? (LABEL_TO_PROVIDER[f2Label] ?? f2Label.toLowerCase()) : null;
      if (mappedProvider && PROVIDER_KEYS[mappedProvider] && !get(PROVIDER_KEYS[mappedProvider])?.trim()) {
        const legacyKey = parsed['fallback2ApiKey'].trim();
        if (legacyKey) {
          set(PROVIDER_KEYS[mappedProvider], legacyKey);
        }
        delete parsed['fallback2ApiKey'];
        // Persist cleaned config only when the legacy key was safely promoted.
        set(`AGENT_CONFIG_${agentId}`, JSON.stringify(parsed));
      }
      delete returnParsed['fallback2ApiKey'];
    }

    return { ...def, ...returnParsed } as AgentConfig;
  },

  setAgentConfig(agentId: string, config: AgentConfig): void {
    const key = `AGENT_CONFIG_${agentId}`;
    const value = JSON.stringify(config);
    set(key, value);
    // Mark this slot as explicitly user-set so diagnostics can distinguish it
    // from file-seeded entries written by loadFromBackend().
    set(`${key}${AGENT_CONFIG_SOURCE_SUFFIX}`, 'user_set');
    void this.saveKeyToCloud(key, value);
    void this.saveToBackend(agentId, config);
  },

  // ── Per-stage max token limits ───────────────────────────────────────────
  //
  //   Priority: AGENT_CONFIG_{agentId}.maxTokens[stage]  →  built-in defaults
  //   These defaults match the values in backend/agent-config.json so that
  //   a fresh install without a config file still behaves identically.

  // ── Overflow factor ──────────────────────────────────────────────────────
  //   API hard limit = configured soft limit × (1 + OVERFLOW_FACTOR).
  //   This pre-authorises a safety buffer so a single step never gets cut
  //   mid-generation. The soft limit is what the user configured (or default).
  //   The hard limit is what we actually send to the LLM API.

  getMaxTokens(agentId: string, stage: string): number {
    const DEFAULTS: Record<string, Record<string, number>> = {
      agent_primary: {
        clarifier:          6000,
        architect_landing:  8000,
        architect_app:     12000,
        architect_superapp:16000,
        tech_lead:         10000,
      },
      agent_build: {
        coder_landing:  8000,
        coder_app:     16000,
        coder_superapp:32000,
      },
      agent_fix: {
        autofix: 4000,
      },
    };

    const raw = get(`AGENT_CONFIG_${agentId}`);
    if (raw) {
      try {
        const cfg = JSON.parse(raw) as Partial<AgentConfig>;
        const stageVal = cfg.maxTokens?.[stage];
        if (typeof stageVal === 'number' && stageVal > 0) {
          // Return hard limit = soft limit × (1 + overflow factor)
          return Math.ceil(stageVal * (1 + OVERFLOW_FACTOR));
        }
      } catch { /* ignore */ }
    }

    const soft = DEFAULTS[agentId]?.[stage] ?? 4000;
    return Math.ceil(soft * (1 + OVERFLOW_FACTOR));
  },

  /** Soft (configured) limit — for display and analytics, without overflow buffer. */
  getSoftMaxTokens(agentId: string, stage: string): number {
    const DEFAULTS: Record<string, Record<string, number>> = {
      agent_primary: {
        clarifier:          6000,
        architect_landing:  8000,
        architect_app:     12000,
        architect_superapp:16000,
        tech_lead:         10000,
      },
      agent_build: {
        coder_landing:  8000,
        coder_app:     16000,
        coder_superapp:32000,
      },
      agent_fix: {
        autofix: 4000,
      },
    };

    const raw = get(`AGENT_CONFIG_${agentId}`);
    if (raw) {
      try {
        const cfg = JSON.parse(raw) as Partial<AgentConfig>;
        const stageVal = cfg.maxTokens?.[stage];
        if (typeof stageVal === 'number' && stageVal > 0) return stageVal;
      } catch { /* ignore */ }
    }

    return DEFAULTS[agentId]?.[stage] ?? 4000;
  },

  // ── Helper: Get API key by provider (generic) ──────────────────────────

  getProviderApiKey(provider: ApiProvider): string {
    return this.getProviderKey(provider) || this.getApiKey();
  },

  // ── Save key with empty value check ────────────────────────────────────
  //
  //   Saves to BOTH LocalStorage AND Supabase (user_config table).
  //   If value is empty (empty string or whitespace only), the save is ignored.

  saveKey(name: string, value: string): void {
    // Проверка: игнорируем пустые значения
    if (!value || value.trim() === '') {
      return;
    }

    // Сначала сохраняем в LocalStorage (мгновенно)
    set(name, value);

    // Затем синхронизируем с Supabase (фоновая операция)
    this.saveKeyToCloud(name, value);
  },

  // ── Save single key to cloud ───────────────────────────────────────────

  async saveKeyToCloud(name: string, value: string): Promise<void> {
    try {
      // Проверяем, существует ли ключ
      const { data: existing, error: fetchError } = await supabase
        .from('user_config')
        .select('key_value')
        .eq('key_name', name)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        // PGRST116 = row not found, это нормально
        // Тихо падаем на localStorage без console.error
        return;
      }

      if (existing) {
        // Обновляем существующий ключ
        const { error: updateError } = await supabase
          .from('user_config')
          .update({ key_value: value })
          .eq('key_name', name);

        if (updateError) {
          // Тихо падаем на localStorage без console.error
          return;
        }
      } else {
        // Создаем новый ключ
        const { error: insertError } = await supabase
          .from('user_config')
          .insert({ key_name: name, key_value: value });

        if (insertError) {
          // Тихо падаем на localStorage без console.error
          return;
        }
      }
    } catch (err) {
      // При любой ошибке (404, PGRST205, network и т.д.) тихо падаем на localStorage
      void err;
    }
  },

  // ── Backend .env provider key sync ───────────────────────────────────────

  /**
   * Saves a provider API key to the backend .env file via POST /provider-keys.
   * Also stores in localStorage as a fallback.
   */
  async saveProviderKey(provider: string, key: string): Promise<void> {
    // Always update localStorage first (instant, no network)
    const storageKey = PROVIDER_KEYS[provider];
    if (storageKey) set(storageKey, key);
    try {
      await studioBackendFetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000'}/provider-keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, key }),
      });
    } catch {
      // backend not running — localStorage-only save is fine
    }
  },

  /**
   * Compatibility shim for legacy bootstrap path.
   * Provider key retrieval is disabled by backend policy; this method must not
   * request or write raw provider key values.
   */
  async loadProviderKeysFromBackend(): Promise<void> {
    try {
      // Optional flags-only probe, never fetches key values and never mutates localStorage.
      await studioBackendFetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000'}/provider-keys`);
    } catch {
      // backend not running — keep existing local/user/cloud values untouched
    }
  },

  // ── Backend agent-config.json sync ───────────────────────────────────────

  /**
   * Loads all agent configs from the local backend (GET /agent-config)
   * and syncs them with localStorage.
   *
   * Source authority rules:
   *   - backend/agent-config.json  (_configSource=factory): ONLY the maxTokens field
   *     is seeded into localStorage. provider/modelId are NOT seeded — these must come
   *     from explicit user selection. Factory config is NEVER route authority.
   *   - backend/agent-config.runtime.json (_configSource=runtime): written when the user
   *     saves Settings. All fields are seeded and labelled backend_runtime_saved.
   *   - Legacy 'backend_file_seed' entries already in localStorage are migrated:
   *     provider/modelId are stripped, leaving only maxTokens. Source marker is
   *     upgraded to 'backend_factory_template'. On next route resolution the build
   *     slot will have no modelId and route construction will require user selection.
   */
  async loadFromBackend(): Promise<void> {
    try {
      const res = await studioBackendFetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000'}/agent-config`);
      if (!res.ok) return;
      const responseData = await res.json() as Record<string, unknown>;

      // Extract the source marker added to the response by GET /agent-config.
      // Absent on old backends — treat absence as 'factory' (safe default).
      const configSource = responseData._configSource === 'runtime' ? 'runtime' : 'factory';

      // Work with the agent entries only (excluding the _configSource metadata field).
      const fileData = { ...responseData };
      delete fileData._configSource;

      const toSync: Array<{ agentId: string; config: AgentConfig }> = [];

      for (const [agentId, fileConfig] of Object.entries(fileData)) {
        if (!fileConfig || typeof fileConfig !== 'object') continue;
        const lsKey    = `AGENT_CONFIG_${agentId}`;
        const sourceKey = `${lsKey}${AGENT_CONFIG_SOURCE_SUFFIX}`;
        const lsRaw    = get(lsKey);
        const marker   = get(sourceKey);

        if (lsRaw !== null) {
          // ── Slot already has a value in localStorage ──────────────────────

          if (marker === 'backend_file_seed') {
            // Legacy factory seed — migrate: strip provider/modelId, keep only maxTokens.
            // After migration, resolveModelWithAuthority will fall through to the next
            // resolution step (primary/engine/selected/no-model) and route construction
            // for the build slot will require explicit user selection.
            try {
              const cfg = JSON.parse(lsRaw) as Record<string, unknown>;
              const maxTokens = (typeof cfg.maxTokens === 'object' && cfg.maxTokens !== null)
                ? cfg.maxTokens : undefined;
              set(lsKey, JSON.stringify(maxTokens ? { maxTokens } : {}));
            } catch {
              set(lsKey, '{}');
            }
            set(sourceKey, 'backend_factory_template');
            console.log(`[ConfigService] Migrated factory-seeded ${agentId} → stripped provider/modelId`);

          } else if (marker === 'backend_factory_template') {
            // Already migrated — skip (do not re-seed or push).

          } else {
            // user_set, backend_runtime_saved, null (pre-migration / unknown) — push to
            // the file if it differs, so the runtime file stays in sync with the user's choice.
            try {
              const lsCfg   = JSON.parse(lsRaw) as AgentConfig;
              const lsNorm   = JSON.stringify(JSON.parse(lsRaw));
              const fileNorm = JSON.stringify(fileConfig);
              if (lsNorm !== fileNorm) {
                toSync.push({ agentId, config: lsCfg });
              }
            } catch {
              // Corrupted localStorage entry — leave as-is (do not overwrite with factory).
            }
          }

        } else {
          // ── Slot is empty in localStorage ────────────────────────────────

          if (configSource === 'runtime') {
            // Runtime file represents explicitly saved user settings — seed all fields.
            set(lsKey, JSON.stringify(fileConfig));
            set(sourceKey, 'backend_runtime_saved');
          } else {
            // Factory config — seed only maxTokens (non-routing).
            // provider/modelId are intentionally NOT seeded so fresh installs require
            // explicit user model selection before generation can proceed.
            const fc        = fileConfig as Record<string, unknown>;
            const maxTokens = (typeof fc.maxTokens === 'object' && fc.maxTokens !== null)
              ? fc.maxTokens : undefined;
            set(lsKey, JSON.stringify(maxTokens ? { maxTokens } : {}));
            set(sourceKey, 'backend_factory_template');
          }
        }
      }

      // Push any user-set values that diverged from the file back to the runtime file.
      if (toSync.length > 0) {
        await Promise.allSettled(toSync.map(({ agentId, config }) => this.saveToBackend(agentId, config)));
        console.log(`[ConfigService] Synced ${toSync.length} agent config(s) from localStorage → backend`);
      } else {
        console.log('[ConfigService] Agent configs in sync with backend');
      }
    } catch {
      // backend not running or unreachable — silently fall back to localStorage
    }
  },

  /**
   * Persists a single agent config update to the backend file
   * (POST /agent-config) in addition to localStorage.
   */
  async saveToBackend(agentId: string, config: AgentConfig): Promise<void> {
    try {
      await studioBackendFetch(`${import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000'}/agent-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentId, config }),
      });
    } catch {
      // backend not running — localStorage-only save is fine
    }
  },

  // ── Sync all keys from cloud to LocalStorage ───────────────────────────
  //
  //   Loads all keys from Supabase user_config table and merges them into
  //   LocalStorage. This is called on app startup to ensure local state
  //   is up-to-date with cloud state.
  //
  //   If the database is unavailable, LocalStorage is preserved and not cleared.

  async syncWithCloud(): Promise<void> {
    try {
      // Загружаем все ключи из Supabase
      const { data: configKeys, error } = await supabase
        .from('user_config')
        .select('key_name, key_value')
        .order('updated_at', { ascending: false });

      if (error) {
        // Тихо падаем на localStorage без console.error
        return;
      }

      if (!configKeys || configKeys.length === 0) {
        return;
      }

      // Сохраняем каждый ключ в LocalStorage
      // Пустые строки и undefined не перезаписывают существующие значения
      for (const { key_name, key_value } of configKeys) {
        if (!key_name) continue;
        // NEVER overwrite agent configs from cloud — local is authoritative
        // Re-enable bidirectional sync when proper conflict resolution is implemented
        if (key_name.startsWith('AGENT_CONFIG_')) continue;
        // Проверяем существующее значение в localStorage
        const existingValue = localStorage.getItem(key_name);
        // Не перезаписываем, если key_value пустая строка, undefined или null
        if (key_value === null || key_value === undefined || key_value === '') {
          continue;
        }
        // Не перезаписываем пустой строкой существующее значение
        if (existingValue !== null && key_value === '') {
          continue;
        }
        set(key_name, key_value);
      }
    } catch (err) {
      // При любой ошибке сохраняем локальные данные без console.error
      void err;
    }
  },
};
