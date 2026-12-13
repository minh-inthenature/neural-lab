import { useSyncExternalStore } from 'react';
import {
  clearAIConfig,
  getStoredAIConfig,
  saveAIConfig,
  subscribeAIConfig,
} from '../services/aiConfig';

/**
 * Reactive hook for reading and updating the device-local BYOK AI configuration.
 */
export function useAIConfig() {
  const config = useSyncExternalStore(
    subscribeAIConfig,
    getStoredAIConfig,
    () => null
  );

  return {
    config,
    hasUserKey: Boolean(config?.apiKey),
    saveConfig: saveAIConfig,
    clearConfig: clearAIConfig,
  };
}
