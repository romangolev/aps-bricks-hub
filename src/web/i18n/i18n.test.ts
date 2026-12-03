import { describe, expect, it } from 'vitest';
import type { Language } from '../settings/settings.js';
import { DE } from './de.js';
import { EN, type MessageId } from './en.js';
import { ES } from './es.js';
import { translate } from './i18n.js';

const PLURAL_KEY = /_(zero|one|two|few|many|other)$/;

describe('translate', () => {
  it('uses the Russian message when present', () => {
    expect(translate('ru', 'topbar.settings')).toBe('Настройки');
  });

  it('falls back to English per message', () => {
    expect(translate('fr' as Language, 'help.docs')).toBe(
      translate('en', 'help.docs'),
    );
  });

  it('fills placeholders and leaves unknown ones', () => {
    expect(translate('en', 'tree.noMatches', { query: 'Tower' })).toContain(
      'Tower',
    );
    expect(translate('en', 'tree.noMatches')).toContain('{query}');
  });
});

describe('plurals', () => {
  it('picks English one and other', () => {
    expect(translate('en', 'documents.elements', { count: 1 })).toBe(
      '1 element',
    );
    expect(translate('en', 'documents.elements', { count: 2 })).toBe(
      '2 elements',
    );
  });

  it('picks Russian one, few, many and other', () => {
    const r = (count: number) =>
      translate('ru', 'documents.elements', { count });
    expect(r(1)).toBe('1 элемент');
    expect(r(2)).toBe('2 элемента');
    expect(r(5)).toBe('5 элементов');
    expect(r(21)).toBe('21 элемент');
    expect(r(11)).toBe('11 элементов');
    expect(r(1.5)).toBe('1,5 элемента');
    expect(r(12345)).toBe('12\u00a0345 элементов');
  });

  it('picks Spanish one, many and other', () => {
    const t = (count: number) =>
      translate('es', 'documents.elements', { count });
    expect(t(1)).toBe('1 elemento');
    expect(t(1000000)).toBe('1.000.000 de elementos');
    expect(t(2)).toBe('2 elementos');
  });

  it('picks German one and other', () => {
    const t = (count: number) =>
      translate('de', 'documents.elements', { count });
    expect(t(1)).toBe('1 Element');
    expect(t(2)).toBe('2 Elemente');
  });

  it('falls back to English for a key missing in es and de', () => {
    const missing = Object.keys(EN).find(
      (id) => !(id in ES) && !(id in DE) && !PLURAL_KEY.test(id),
    ) as MessageId | undefined;
    if (!missing) return;
    expect(translate('es', missing)).toBe(translate('en', missing));
    expect(translate('de', missing)).toBe(translate('en', missing));
  });

  it('does not accept unknown ids', () => {
    // @ts-expect-error unknown id
    translate('en', 'documents.nope', { count: 1 });
  });
});

describe('plural counts', () => {
  it('formats the count for the language', () => {
    expect(translate('en', 'documents.elements', { count: 12345 })).toBe(
      '12,345 elements',
    );
    expect(translate('de', 'documents.elements', { count: 12345 })).toBe(
      '12.345 Elemente',
    );
  });
});
