import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAIConfig } from '../../hooks/useAIConfig';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { testAIConnection } from '../../services/aiClient';
import { AI_PROVIDER_PRESETS } from '../../services/aiConfig';
import type {
  AIConnectionStatus,
  AIHealthStatus,
  AIProvider,
} from '../../types/ai';

interface AIConfigPanelProps {
  variant?: 'card' | 'inline';
  serverHealth?: AIHealthStatus | null;
  onSaved?: () => void;
  onCleared?: () => void;
  onClose?: () => void;
}

const CUSTOM_MODEL_OPTION = '__custom__';
const PROVIDERS: AIProvider[] = ['gemini', 'openai', 'custom'];

function isPresetModel(provider: AIProvider, model: string): boolean {
  return AI_PROVIDER_PRESETS[provider].models.includes(model);
}

export function AIConfigPanel({
  variant = 'card',
  serverHealth,
  onSaved,
  onCleared,
  onClose,
}: AIConfigPanelProps) {
  const isOnline = useOnlineStatus();
  const { config, hasUserKey, saveConfig, clearConfig } = useAIConfig();

  const initialProvider: AIProvider = config?.provider ?? 'gemini';
  const initialModel =
    config?.model ?? AI_PROVIDER_PRESETS[initialProvider].defaultModel;

  const [provider, setProvider] = useState<AIProvider>(initialProvider);
  const [model, setModel] = useState<string>(initialModel);
  const [useCustomModelInput, setUseCustomModelInput] = useState<boolean>(
    initialProvider === 'custom' || !isPresetModel(initialProvider, initialModel)
  );
  const [baseUrl, setBaseUrl] = useState<string>(
    config?.baseUrl ?? AI_PROVIDER_PRESETS.custom.defaultBaseUrl ?? ''
  );
  const [apiKey, setApiKey] = useState<string>(config?.apiKey ?? '');
  const [showKey, setShowKey] = useState(false);

  const [testing, setTesting] = useState(false);
  const [localTestStatus, setLocalTestStatus] =
    useState<AIConnectionStatus | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!config) return;
    setProvider(config.provider);
    setModel(config.model);
    setUseCustomModelInput(
      config.provider === 'custom' || !isPresetModel(config.provider, config.model)
    );
    setBaseUrl(
      config.baseUrl ?? AI_PROVIDER_PRESETS.custom.defaultBaseUrl ?? ''
    );
    setApiKey(config.apiKey);
    setLocalTestStatus(config.status ?? null);
  }, [config]);

  const handleProviderChange = (nextProvider: AIProvider) => {
    const prevPresets = AI_PROVIDER_PRESETS[provider].models;
    const nextPreset = AI_PROVIDER_PRESETS[nextProvider];
    setProvider(nextProvider);
    setLocalTestStatus(null);
    setFeedback(null);

    if (!model.trim() || prevPresets.includes(model) || nextProvider !== 'custom') {
      if (nextProvider === 'custom') {
        setModel(model.trim() || nextPreset.defaultModel);
        setUseCustomModelInput(true);
      } else {
        setModel(nextPreset.defaultModel);
        setUseCustomModelInput(false);
      }
    } else {
      setUseCustomModelInput(true);
    }

    if (nextProvider === 'custom' && !baseUrl.trim()) {
      setBaseUrl(nextPreset.defaultBaseUrl ?? 'https://api.openai.com/v1');
    }
  };

  const handleModelSelectChange = (value: string) => {
    setLocalTestStatus(null);
    setFeedback(null);
    if (value === CUSTOM_MODEL_OPTION) {
      setUseCustomModelInput(true);
      if (isPresetModel(provider, model)) {
        setModel('');
      }
    } else {
      setUseCustomModelInput(false);
      setModel(value);
    }
  };

  const validateForm = (): { ok: true; cleanKey: string; cleanModel: string; cleanBaseUrl?: string } | { ok: false; message: string } => {
    const cleanKey = apiKey.trim();
    if (!cleanKey) {
      return { ok: false, message: 'Please paste an API key first.' };
    }
    const cleanModel =
      model.trim() || AI_PROVIDER_PRESETS[provider].defaultModel;
    let cleanBaseUrl: string | undefined;
    if (provider === 'custom') {
      const candidate = (
        baseUrl.trim() ||
        AI_PROVIDER_PRESETS.custom.defaultBaseUrl ||
        ''
      ).replace(/\/+$/, '');
      if (!/^https?:\/\/.+/i.test(candidate)) {
        return {
          ok: false,
          message: 'Custom Base URL must start with http:// or https://.',
        };
      }
      cleanBaseUrl = candidate;
    }
    return { ok: true, cleanKey, cleanModel, cleanBaseUrl };
  };

  const handleTestConnection = async () => {
    const check = validateForm();
    if (!check.ok) {
      setFeedback({ type: 'error', message: check.message });
      return;
    }
    if (!isOnline) {
      setFeedback({
        type: 'error',
        message: 'Connect to the internet to test your API key.',
      });
      return;
    }

    setTesting(true);
    setFeedback(null);
    try {
      const res = await testAIConnection({
        provider,
        model: check.cleanModel,
        apiKey: check.cleanKey,
        baseUrl: check.cleanBaseUrl,
      });

      const matchesSaved =
        config &&
        config.apiKey === check.cleanKey &&
        config.provider === provider &&
        config.model === check.cleanModel &&
        (config.baseUrl ?? undefined) === check.cleanBaseUrl;

      if (res.ok) {
        setLocalTestStatus('connected');
        setFeedback({
          type: 'success',
          message: `Connected to ${AI_PROVIDER_PRESETS[provider].label} (${check.cleanModel}).`,
        });
        if (matchesSaved) {
          saveConfig({
            provider,
            model: check.cleanModel,
            apiKey: check.cleanKey,
            baseUrl: check.cleanBaseUrl,
            status: 'connected',
            lastError: null,
            testedAt: Date.now(),
          });
        }
      } else {
        const isInvalid = res.error === 'INVALID_API_KEY';
        setLocalTestStatus(isInvalid ? 'invalid' : 'not_configured');
        setFeedback({
          type: 'error',
          message: res.message || 'Connection test failed.',
        });
        if (matchesSaved && isInvalid) {
          saveConfig({
            provider,
            model: check.cleanModel,
            apiKey: check.cleanKey,
            baseUrl: check.cleanBaseUrl,
            status: 'invalid',
            lastError: res.message || 'Invalid API key',
            testedAt: Date.now(),
          });
        }
      }
    } catch (err) {
      setLocalTestStatus('invalid');
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to test connection.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const check = validateForm();
    if (!check.ok) {
      setFeedback({ type: 'error', message: check.message });
      return;
    }

    const nextStatus: AIConnectionStatus =
      localTestStatus === 'invalid' ? 'connected' : localTestStatus ?? 'connected';

    saveConfig({
      provider,
      model: check.cleanModel,
      apiKey: check.cleanKey,
      baseUrl: check.cleanBaseUrl,
      status: nextStatus,
      lastError: null,
      testedAt: localTestStatus === 'connected' ? Date.now() : null,
    });
    setLocalTestStatus('connected');
    setFeedback({
      type: 'success',
      message: 'API key saved locally. AI Tutor and module generation are ready.',
    });
    onSaved?.();
  };

  const handleClear = () => {
    clearConfig();
    setApiKey('');
    setLocalTestStatus(null);
    setFeedback({
      type: 'success',
      message: 'Saved API key cleared from this device.',
    });
    onCleared?.();
  };

  const effectiveStatus: AIConnectionStatus =
    localTestStatus ??
    (hasUserKey
      ? config?.status ?? 'connected'
      : serverHealth?.aiConfigured
      ? 'connected'
      : 'not_configured');

  const isEnvFallbackOnly = !hasUserKey && Boolean(serverHealth?.aiConfigured);
  const presetModels = AI_PROVIDER_PRESETS[provider].models;

  const containerClass =
    variant === 'card'
      ? 'nl-card p-5 space-y-4'
      : 'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 space-y-3.5';

  return (
    <div className={containerClass}>
      {/* Header + Status Pill */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2
              className={`font-sans font-semibold text-[var(--text-primary)] ${
                variant === 'card' ? 'text-base' : 'text-[15px]'
              }`}
            >
              AI Configuration
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Bring your own API key to unlock AI Tutor, Paper Companion, and dynamic modules.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {effectiveStatus === 'connected' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-sage-ink)]">
              <CheckCircle2 className="h-3 w-3" />
              {isEnvFallbackOnly ? 'Connected (.env)' : 'Connected'}
            </span>
          ) : effectiveStatus === 'invalid' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-danger)]">
              <XCircle className="h-3 w-3" />
              Invalid Key
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)]" />
              Not Configured
            </span>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Configuration"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {isEnvFallbackOnly && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
          Currently using the server <code className="text-[var(--accent-primary-ink)]">.env</code> fallback ({serverHealth?.provider}). Save a key below to override it on this device.
        </div>
      )}

      {/* Provider Selector */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[var(--text-primary)]">Provider</span>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1">
          {PROVIDERS.map((p) => {
            const active = provider === p;
            const shortLabel =
              p === 'gemini' ? 'Google Gemini' : p === 'openai' ? 'OpenAI' : 'Custom';
            return (
              <button
                key={p}
                type="button"
                onClick={() => handleProviderChange(p)}
                className={`min-h-[34px] rounded-lg px-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Base URL */}
      {provider === 'custom' && (
        <label className="block space-y-1">
          <span className="block text-xs font-medium text-[var(--text-primary)]">
            OpenAI-Compatible Base URL
          </span>
          <input
            type="url"
            value={baseUrl}
            onChange={(e) => {
              setBaseUrl(e.target.value);
              setLocalTestStatus(null);
              setFeedback(null);
            }}
            placeholder="https://api.openai.com/v1"
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
          />
        </label>
      )}

      {/* Model Selector / Custom Input */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-[var(--text-primary)]">Model</span>
        {presetModels.length > 0 && (
          <select
            value={
              useCustomModelInput || !isPresetModel(provider, model)
                ? CUSTOM_MODEL_OPTION
                : model
            }
            onChange={(e) => handleModelSelectChange(e.target.value)}
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--text-primary)] focus:outline-none"
          >
            {presetModels.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
            <option value={CUSTOM_MODEL_OPTION}>Custom model ID...</option>
          </select>
        )}

        {(provider === 'custom' || useCustomModelInput || !isPresetModel(provider, model)) && (
          <input
            type="text"
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              setLocalTestStatus(null);
              setFeedback(null);
            }}
            placeholder={
              provider === 'custom'
                ? 'e.g. gpt-4o-mini, deepseek-chat, llama-3.3-70b'
                : 'Enter custom model ID'
            }
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
          />
        )}
      </div>

      {/* API Key Input */}
      <div className="space-y-1">
        <label htmlFor={`nl-api-key-${variant}`} className="block text-xs font-medium text-[var(--text-primary)]">
          API Key
        </label>
        <div className="relative">
          <input
            id={`nl-api-key-${variant}`}
            type={showKey ? 'text' : 'password'}
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value);
              setLocalTestStatus(null);
              setFeedback(null);
            }}
            autoComplete="off"
            spellCheck={false}
            placeholder={
              provider === 'gemini'
                ? 'AIza...'
                : provider === 'openai'
                ? 'sk-...'
                : 'Paste provider API key...'
            }
            className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] py-2 pl-3 pr-10 font-mono text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowKey((v) => !v)}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            className="absolute inset-y-0 right-1.5 flex w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {(feedback || (config?.status === 'invalid' && config.lastError && !feedback)) && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            feedback?.type === 'success'
              ? 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'
              : 'border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]'
          }`}
        >
          {feedback?.message || config?.lastError}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={!apiKey.trim() || testing || !isOnline}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] disabled:opacity-45"
        >
          {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Test Connection
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={!apiKey.trim() || testing}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full bg-[var(--btn-primary-bg)] px-5 text-xs font-medium text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-45"
        >
          Save
        </button>

        {hasUserKey && (
          <button
            type="button"
            onClick={handleClear}
            disabled={testing}
            className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] px-3.5 text-xs font-medium text-[var(--accent-danger)] transition hover:bg-[var(--accent-danger-soft)] disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Key
          </button>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
        Stored locally in this browser/device only. Sent in per-request headers to your selected provider and never logged or saved on the server.
      </p>
    </div>
  );
}
