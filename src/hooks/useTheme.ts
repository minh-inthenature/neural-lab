import { useSyncExternalStore } from 'react';
import {
  getStoredTheme,
  setTheme,
  subscribeTheme,
  toggleTheme,
  type ThemePreset,
} from '../services/theme';

/**
 * Reactive hook for reading and switching between Warm Cream and Warm Forest themes.
 */
export function useTheme() {
  const theme: ThemePreset = useSyncExternalStore(
    subscribeTheme,
    getStoredTheme,
    () => 'cream'
  );

  return {
    theme,
    isForest: theme === 'forest',
    setTheme,
    toggleTheme,
  };
}
