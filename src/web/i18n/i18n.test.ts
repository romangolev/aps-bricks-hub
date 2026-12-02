import { describe, expect, it } from 'vitest';
import { translate } from './i18n.js';

describe('translate', () => {
  it('uses the Russian message when present', () => {
    expect(translate('ru', 'topbar.settings')).toBe('Настройки');
  });

  it('falls back to English per message', () => {
    expect(translate('ru', 'help.docs')).toBe(translate('en', 'help.docs'));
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
    expect(r(1.5)).toBe('1.5 элемента');
  });

  it('does not accept unknown ids', () => {
    // @ts-expect-error unknown id
    translate('en', 'documents.nope', { count: 1 });
  });
});
