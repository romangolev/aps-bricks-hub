import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const tree = readFileSync('src/web/styles/tree.css', 'utf8');

const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return tree.match(new RegExp(`(^|\\n)${escaped} \\{[^}]*\\}`))?.[0] ?? '';
};

describe('documents quick settings', () => {
  it('reveals its content in place instead of reflowing it', () => {
    const inner = rule(
      '.tree-panel > .abh-quick[data-open] > .abh-quick__inner',
    );
    expect(inner).toMatch(/align-self: start;/);
    expect(inner).toMatch(/translate: none;/);
    expect(inner).not.toMatch(/flex-wrap: wrap/);
  });

  it('stops clipping once open so the recent strip overlay shows', () => {
    const open = rule('.tree-panel > .abh-quick[data-open="true"][data-ready]');
    expect(open).toMatch(/overflow: visible;/);
    expect(open).toMatch(/overflow 0s linear 160ms/);
    expect(open).toMatch(/transition-behavior: allow-discrete;/);
  });
});

describe('recent strip styles', () => {
  it('uses tokens and logical properties only', () => {
    const blocks = tree.match(/\.recent-strip[^{]*\{[^}]*\}/g) ?? [];
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
      expect(block).not.toMatch(
        /(^|\s)(left|right|margin-left|margin-right|padding-left|padding-right):/m,
      );
    }
  });
});
