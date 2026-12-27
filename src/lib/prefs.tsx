import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export interface Prefs {
  theme: 'light' | 'dark' | 'system';
  dataSaver: boolean;
  mutedWords: string[];
}

const KEY = 'pulse-prefs';

const defaults: Prefs = { theme: 'system', dataSaver: false, mutedWords: [] };

interface PrefsContextValue {
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
}

const PrefsContext = createContext<PrefsContextValue>({
  prefs: defaults,
  setPrefs: () => {},
});

export function prefersDark(prefs: Prefs): boolean {
  if (prefs.theme === 'dark') return true;
  if (prefs.theme === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyTheme(prefs: Prefs) {
  document.documentElement.classList.toggle('dark', prefersDark(prefs));
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefsState] = useState<Prefs>(defaults);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setPrefsState({ ...defaults, ...JSON.parse(raw) });
    } catch {
      // keep defaults
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(prefs);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setPrefs(next: Prefs) {
    setPrefsState(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage unavailable
    }
    applyTheme(next);
  }

  return (
    <PrefsContext.Provider value={{ prefs, setPrefs }}>
      {children}
    </PrefsContext.Provider>
  );
}

export function usePrefs() {
  return useContext(PrefsContext);
}

export function savePrefs(prefs: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  applyTheme(prefs);
}

export function clearCachedMedia(): number {
  let freed = 0;
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith('pulse-cache:')) {
        freed += (localStorage.getItem(k) || '').length;
        localStorage.removeItem(k);
      }
    }
  } catch {
    return 0;
  }
  return freed;
}

export function cacheUsage(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith('pulse-cache:')) total += (localStorage.getItem(k) || '').length;
    }
  } catch {
    return 0;
  }
  return total;
}
