import i18next from 'i18next';
import { useCallback } from 'react';
import { useSettings } from '../settings/SettingsContext.js';
import {
  LANGUAGES,
  type Language,
  readSettings,
} from '../settings/settings.js';
import { DE } from './de.js';
import { EN, type MessageId } from './en.js';
import { ES } from './es.js';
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

export function translate(
  language: Language,
  id: MessageId,
  vars: Vars = {},
): string {
  return instance.getFixedT(language)(id, vars) as string;
}

export function translateNow(id: MessageId, vars?: Vars): string {
  return translate(readSettings().language, id, vars);
}

export function useT(): (id: MessageId, vars?: Vars) => string {
  const { language } = useSettings().settings;
  return useCallback((id, vars) => translate(language, id, vars), [language]);
}
