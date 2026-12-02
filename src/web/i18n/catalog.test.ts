import { describe, expect, it } from 'vitest';
import { EN } from './en.js';
import { RU } from './ru.js';

const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const PLURAL = /^(.+)_(zero|one|two|few|many|other)$/;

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

describe('message catalog', () => {
  it('has no Russian key missing from English', () => {
    const bases = new Set(pluralGroups(Object.keys(EN)).keys());
    const unknown = Object.keys(RU).filter((id) => {
      const m = PLURAL.exec(id);
      return !(id in EN) && !(m && bases.has(m[1] as string));
    });
    expect(unknown).toEqual([]);
  });

  it('keeps the same placeholders in every Russian message', () => {
    for (const [id, text] of Object.entries(RU)) {
      const m = PLURAL.exec(id);
      const en =
        (EN as Record<string, string>)[id] ??
        (m && (EN as Record<string, string>)[`${m[1]}_other`]);
      if (en === undefined || en === null) continue;
      expect(placeholders(text ?? ''), id).toEqual(placeholders(en));
    }
  });

  it('gives every plural group an other form', () => {
    for (const [base, cats] of pluralGroups(Object.keys(EN))) {
      expect(cats.has('other'), base).toBe(true);
    }
    for (const [base, cats] of pluralGroups(Object.keys(RU))) {
      expect(cats.has('other'), base).toBe(true);
    }
  });

  it('covers every category Russian requires in each Russian plural group', () => {
    const required = new Intl.PluralRules('ru-RU')
      .resolvedOptions()
      .pluralCategories.filter((c) => c !== 'other');
    for (const [base, cats] of pluralGroups(Object.keys(RU))) {
      for (const category of required) {
        expect(cats.has(category), `${base}_${category}`).toBe(true);
      }
    }
  });

  it('reports Russian coverage', () => {
    const missing = Object.keys(EN).filter((id) => !(id in RU));
    console.info(
      `ru coverage ${Object.keys(EN).length - missing.length}/${Object.keys(EN).length}, missing ${missing.length}`,
    );
  });
});
