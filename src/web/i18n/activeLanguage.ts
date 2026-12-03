import type { Language } from '../settings/settings.js';

let active: Language | undefined;

export function setActiveLanguage(language: Language): void {
  active = language;
}

export function getActiveLanguage(): Language | undefined {
  return active;
}
