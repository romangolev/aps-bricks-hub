import { useCallback } from 'react';
import { useSettings } from '../settings/SettingsContext.js';
import { type Language, readSettings } from '../settings/settings.js';
import { type CatalogKey, EN, type MessageId } from './en.js';
import { localeOf } from './format.js';
import { RU } from './ru.js';

export type Vars = Readonly<Record<string, string | number>>;

const CATALOGS: Record<Language, Partial<Record<CatalogKey, string>>> = {
  en: EN,
  ru: RU,
};

export function pluralCategory(language: Language, count: number): string {
  return new Intl.PluralRules(localeOf(language)).select(count);
}

function lookup(language: Language, id: MessageId, count: unknown): string {
  const read = (lang: Language, key: string) =>
    (CATALOGS[lang] as Record<string, string | undefined>)[key];
  const keys =
    typeof count === 'number'
      ? [`${id}_${pluralCategory(language, count)}`, `${id}_other`, id]
      : [id];
  for (const lang of language === 'en'
    ? ([language] as const)
    : [language, 'en' as const]) {
    for (const key of keys) {
      const found = read(lang, key);
      if (found !== undefined) return found;
    }
  }
  return id;
}

export function translate(
  language: Language,
  id: MessageId,
  vars: Vars = {},
): string {
  const template = lookup(language, id, vars.count);
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function translateNow(id: MessageId, vars?: Vars): string {
  return translate(readSettings().language, id, vars);
}

export function useT(): (id: MessageId, vars?: Vars) => string {
  const { language } = useSettings().settings;
  return useCallback((id, vars) => translate(language, id, vars), [language]);
}
