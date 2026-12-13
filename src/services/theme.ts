export type ThemePreset = 'cream' | 'forest';

export const THEME_STORAGE_KEY = 'neural_lab_theme_v1';

const THEME_META_COLORS: Record<ThemePreset, string> = {
  cream: '#F6F4EF',
  forest: '#121915',
};

const listeners = new Set<() => void>();
let cachedTheme: ThemePreset | undefined = undefined;
let storageListenerAttached = false;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function hasStorage(): boolean {
  return hasWindow() && typeof window.localStorage !== 'undefined';
}

function normalizeTheme(raw: unknown): ThemePreset {
  return raw === 'forest' ? 'forest' : 'cream';
}

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Returns the persisted theme preset from localStorage ('cream' by default).
 */
export function getStoredTheme(): ThemePreset {
  if (!hasStorage()) {
    return cachedTheme ?? 'cream';
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    const next = normalizeTheme(raw);
    cachedTheme = next;
    return next;
  } catch {
    return cachedTheme ?? 'cream';
  }
}

/**
 * Applies the active theme attribute to <html> and updates <meta name="theme-color">.
 */
export function applyTheme(theme: ThemePreset): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeTheme(theme);
  document.documentElement.setAttribute('data-theme', normalized);
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', THEME_META_COLORS[normalized]);
  }
}

/**
 * Persists, applies, and notifies subscribers of a theme change.
 */
export function setTheme(theme: ThemePreset): ThemePreset {
  const normalized = normalizeTheme(theme);
  cachedTheme = normalized;
  if (hasStorage()) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota errors
    }
  }
  applyTheme(normalized);
  emitChange();
  return normalized;
}

/**
 * Toggles between 'cream' (Warm Cream) and 'forest' (Warm Forest).
 */
export function toggleTheme(): ThemePreset {
  const current = getStoredTheme();
  return setTheme(current === 'cream' ? 'forest' : 'cream');
}

/**
 * Subscribes to local and cross-tab theme updates.
 */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);

  if (hasWindow() && !storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener('storage', (event) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        cachedTheme = undefined;
        const next = getStoredTheme();
        applyTheme(next);
        emitChange();
      }
    });
  }

  return () => {
    listeners.delete(listener);
  };
}
