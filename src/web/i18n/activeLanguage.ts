import type { Language } from '../settings/settings.js';

let active: Language | undefined;
const listeners = new Set<(language: Language) => void>();

export function setActiveLanguage(language: Language): void {
  if (active === language) return;
  active = language;
  for (const listener of listeners) {
    queueMicrotask(() => listener(active ?? language));
  }
}

export function getActiveLanguage(): Language | undefined {
  return active;
}

export function onActiveLanguageChange(
  listener: (language: Language) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
