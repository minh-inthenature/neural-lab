import type { AIProvider, UserAIConfig } from '../types/ai';

export const AI_CONFIG_STORAGE_KEY = 'neural_lab_ai_config_v1';

export interface AIProviderPreset {
  label: string;
  defaultModel: string;
  models: string[];
  defaultBaseUrl?: string;
}

export const AI_PROVIDER_PRESETS: Record<AIProvider, AIProviderPreset> = {
  gemini: {
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  },
  openai: {
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'o4-mini'],
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    defaultModel: 'gpt-4o-mini',
    models: [],
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedConfig: UserAIConfig | null = null;
let storageListenerAttached = false;

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function normalizeProvider(raw: unknown): AIProvider {
  if (raw === 'openai' || raw === 'custom' || raw === 'gemini') {
    return raw;
  }
  return 'gemini';
}

function parseConfig(raw: string | null): UserAIConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserAIConfig> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const provider = normalizeProvider(parsed.provider);
    const apiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
    if (!apiKey) return null;
    const preset = AI_PROVIDER_PRESETS[provider];
    const model =
      typeof parsed.model === 'string' && parsed.model.trim()
        ? parsed.model.trim()
        : preset.defaultModel;
    const baseUrl =
      provider === 'custom' && typeof parsed.baseUrl === 'string'
        ? parsed.baseUrl.trim()
        : undefined;
    const status =
      parsed.status === 'connected' || parsed.status === 'invalid' || parsed.status === 'not_configured'
        ? parsed.status
        : 'connected';
    return {
      provider,
      model,
      apiKey,
      ...(baseUrl ? { baseUrl } : {}),
      status,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
      testedAt: typeof parsed.testedAt === 'number' ? parsed.testedAt : null,
    };
  } catch {
    return null;
  }
}

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Returns the stored BYOK AI configuration from localStorage with referential stability.
 */
export function getStoredAIConfig(): UserAIConfig | null {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedConfig;
    }
    cachedRaw = raw;
    cachedConfig = parseConfig(raw);
    return cachedConfig;
  } catch {
    return null;
  }
}

/**
 * Persists the user's AI configuration locally and notifies subscribers immediately.
 */
export function saveAIConfig(config: UserAIConfig): UserAIConfig {
  const provider = normalizeProvider(config.provider);
  const preset = AI_PROVIDER_PRESETS[provider];
  const normalized: UserAIConfig = {
    provider,
    model: config.model.trim() || preset.defaultModel,
    apiKey: config.apiKey.trim(),
    ...(provider === 'custom' && config.baseUrl?.trim()
      ? { baseUrl: config.baseUrl.trim().replace(/\/$/, '') }
      : {}),
    status: config.status ?? 'connected',
    lastError: config.lastError ?? null,
    testedAt: config.testedAt ?? null,
  };

  if (hasStorage()) {
    const serialized = JSON.stringify(normalized);
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, serialized);
    cachedRaw = serialized;
  }
  cachedConfig = normalized;
  emitChange();
  return normalized;
}

/**
 * Removes the stored BYOK AI configuration from localStorage.
 */
export function clearAIConfig(): void {
  if (hasStorage()) {
    window.localStorage.removeItem(AI_CONFIG_STORAGE_KEY);
  }
  cachedRaw = null;
  cachedConfig = null;
  emitChange();
}

/**
 * Subscribes to local and cross-tab changes to the AI configuration.
 */
export function subscribeAIConfig(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window !== 'undefined' && !storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener('storage', (event) => {
      if (event.key === AI_CONFIG_STORAGE_KEY || event.key === null) {
        cachedRaw = undefined;
        emitChange();
      }
    });
  }

  return () => {
    listeners.delete(listener);
  };
}

/**
 * Builds per-request BYOK headers when an API key is configured locally (or overridden for testing).
 */
export function getAIRequestHeaders(
  override?: Partial<UserAIConfig> | null
): Record<string, string> {
  const source =
    override && typeof override.apiKey === 'string'
      ? override
      : getStoredAIConfig();

  const apiKey = source?.apiKey?.trim();
  if (!apiKey) return {};

  const provider = normalizeProvider(source?.provider);
  const preset = AI_PROVIDER_PRESETS[provider];
  const model = source?.model?.trim() || preset.defaultModel;
  const headers: Record<string, string> = {
    'X-AI-Provider': provider,
    'X-AI-Model': model,
    'X-AI-API-Key': apiKey,
  };

  if (provider === 'custom') {
    const baseUrl = source?.baseUrl?.trim();
    if (baseUrl) {
      headers['X-AI-Base-URL'] = baseUrl.replace(/\/$/, '');
    }
  }

  return headers;
}
