import { describe, expect, it } from 'vitest';
import { DE } from './de.js';
import { EN } from './en.js';
import { ES } from './es.js';
import { RU } from './ru.js';

const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const PLURAL = /^(.+)_(zero|one|two|few|many|other)$/;

const en = EN as Record<string, string>;

const pluralGroups = (keys: string[]) => {
  const groups = new Map<string, Set<string>>();
  for (const key of keys) {
    const m = PLURAL.exec(key);
    if (m)
      groups.set(
        m[1] as string,
        (groups.get(m[1] as string) ?? new Set()).add(m[2] as string),
      );
  }
  return groups;
};

const enBases = new Set(pluralGroups(Object.keys(EN)).keys());

const CATALOGS = [
  ['ru', 'ru-RU', RU],
  ['es', 'es-ES', ES],
  ['de', 'de-DE', DE],
] as const;

describe('message catalog', () => {
  it('gives every English plural group an other form', () => {
    for (const [base, cats] of pluralGroups(Object.keys(EN))) {
      expect(cats.has('other'), base).toBe(true);
    }
  });

  describe.each(CATALOGS)('%s', (language, locale, catalog) => {
    const messages = catalog as Record<string, string | undefined>;
    const keys = Object.keys(messages);

    it('has no key missing from English', () => {
      const unknown = keys.filter((id) => {
        const m = PLURAL.exec(id);
        return !(id in en) && !(m && enBases.has(m[1] as string));
      });
      expect(unknown).toEqual([]);
    });

    it('keeps the English placeholders in every message', () => {
      for (const [id, text] of Object.entries(messages)) {
        const m = PLURAL.exec(id);
        const source = en[id] ?? (m && en[`${m[1]}_other`]);
        if (!source) continue;
        const strip = (list: (string | undefined)[]) =>
          m ? list.filter((name) => name !== 'count') : list;
        expect(strip(placeholders(text ?? '')), `${language} ${id}`).toEqual(
          strip(placeholders(source)),
        );
      }
    });

    it('covers every plural category the language needs', () => {
      const required = new Intl.PluralRules(locale).resolvedOptions()
        .pluralCategories;
      for (const [base, cats] of pluralGroups(keys)) {
        for (const category of required) {
          expect(cats.has(category), `${language} ${base}_${category}`).toBe(
            true,
          );
        }
      }
    });

    it('reports missing translations', () => {
      const total = Object.keys(EN).length;
      const missing = Object.keys(EN).filter((id) => !(id in messages));
      console.info(
        `${language} coverage ${total - missing.length}/${total}, missing ${missing.length}`,
      );
    });
  });
});
