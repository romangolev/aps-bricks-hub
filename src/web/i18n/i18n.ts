import i18next from 'i18next';
import { useCallback } from 'react';
import { useSettings } from '../settings/SettingsContext.js';
import {
  LANGUAGES,
  type Language,
  readSettings,
} from '../settings/settings.js';
import { getActiveLanguage } from './activeLanguage.js';
import { DE } from './de.js';
import { EN, type MessageId } from './en.js';
import { ES } from './es.js';
import { formatCount } from './format.js';
import { RU } from './ru.js';

export type Vars = Readonly<Record<string, string | number>>;

const instance = i18next.createInstance();

void instance.init({
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: [...LANGUAGES],
  resources: {
    en: { translation: EN },
    ru: { translation: RU },
    es: { translation: ES },
    de: { translation: DE },
  },
  interpolation: { prefix: '{', suffix: '}', escapeValue: false },
  returnNull: false,
  initAsync: false,
});

const PLACEHOLDER = /\{(\w+)\}/g;

export function translate(
  language: Language,
  id: MessageId,
  vars: Vars = {},
): string {
  const fixed = instance.getFixedT(language);
  if (typeof vars.count !== 'number') return fixed(id, vars) as string;
  const template = fixed(id, { count: vars.count, skipInterpolation: true });
  return (template as string).replace(PLACEHOLDER, (match, name: string) => {
    if (name === 'count') return formatCount(vars.count as number, language);
    return name in vars ? String(vars[name]) : match;
  });
}

export function translateNow(id: MessageId, vars?: Vars): string {
  const language = getActiveLanguage() ?? readSettings().language;
  return translate(language, id, vars);
}

export function useLanguage(): Language {
  return useSettings().settings.language;
}

export function useT(): (id: MessageId, vars?: Vars) => string {
  const language = useLanguage();
  return useCallback((id, vars) => translate(language, id, vars), [language]);
}
