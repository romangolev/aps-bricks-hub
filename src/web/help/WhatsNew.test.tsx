import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '../test/render.js';
import { WhatsNew } from './WhatsNew.js';

vi.mock('./changelog.js', () => ({
  useChangelog: () => ({
    releases: [
      {
        version: '2026.12.5',
        date: '2026-12-18',
        features: ['add thing'],
        fixes: [],
      },
    ],
    more: true,
  }),
}));

describe('WhatsNew', () => {
  it('lists releases and links to all of them', () => {
    render(<WhatsNew />);
    expect(screen.getByRole('heading', { name: /2026\.12\.5/ })).toBeTruthy();
    expect(screen.getByText('add thing')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Fixes' })).toBeNull();
    expect(
      screen.getByRole('link', { name: /All releases on GitHub/ }),
    ).toBeTruthy();
  });
});
