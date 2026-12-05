import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dockTheme = readFileSync('src/web/layout/dockTheme.css', 'utf8');

describe('dock tab titles', () => {
  it('shrinks inactive tabs first and keeps the close button in flow', () => {
    expect(dockTheme).toMatch(/\.bsh-dock \.dv-tab \{[^}]*flex-shrink: 1;/s);
    expect(dockTheme).toMatch(
      /\.bsh-dock \.dv-tab\.dv-inactive-tab \{\s*flex-shrink: 100000;/,
    );
    const rule = dockTheme.match(
      /\.bsh-dock \.dv-tab \.dv-default-tab-action \{[^}]*\}/,
    )?.[0];
    expect(rule).not.toMatch(/display: none/);
    expect(rule).toMatch(/clip-path: inset\(50%\);/);
    expect(dockTheme).toMatch(
      /\.bsh-dock \.dv-tab:hover \.dv-default-tab-action,\s*\.bsh-dock \.dv-tab:focus-within \.dv-default-tab-action,\s*\.bsh-dock \.dv-tab\.dv-active-tab \.dv-default-tab-action \{\s*position: static;\s*clip-path: none;/,
    );
  });

  it('ellipsizes a title inside its own tab when the tab is too narrow', () => {
    expect(dockTheme).toMatch(
      /\.bsh-dock \.dv-default-tab-content \{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;/s,
    );
  });

  it('keeps the close button of a collapsed rail tab at its own size', () => {
    const rule = dockTheme.match(
      /\.bsh-dock \.dv-groupview\[data-collapsed="width"\] \.dv-default-tab-action \{[^}]*\}/,
    )?.[0];
    expect(rule).toBeDefined();
    expect(rule).not.toMatch(/width: \d+%|aspect-ratio/);
  });
});
