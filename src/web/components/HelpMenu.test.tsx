import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Changelog } from '../help/changelog.js';
import { render } from '../test/render.js';
import { HelpMenu } from './HelpMenu.js';

const open = vi.fn();
vi.mock('../modal/index.js', async (load) => ({
  ...(await load<typeof import('../modal/index.js')>()),
  useModal: () => ({ open }),
}));

let changelog: Changelog | null = null;
vi.mock('../help/changelog.js', () => ({
  useChangelog: () => changelog,
}));

describe('HelpMenu', () => {
  beforeEach(() => {
    changelog = null;
  });

  it('opens the keyboard shortcuts window', () => {
    render(<HelpMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    fireEvent.click(
      screen.getByRole('menuitem', { name: /Keyboard shortcuts/ }),
    );
    expect(open).toHaveBeenCalledWith('help.shortcuts');
  });

  it('shows the app version and build', () => {
    render(<HelpMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByText(/^Version \S+ \(build \S+\)$/)).toBeTruthy();
  });

  it('links to the documentation in a new tab', () => {
    render(<HelpMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(
      screen.getByRole('menuitem', { name: /Documentation/ }),
    ).toBeTruthy();
  });

  it("hides What's new without a changelog", () => {
    render(<HelpMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.queryByRole('menuitem', { name: /What's new/ })).toBeNull();
  });

  it("opens What's new when a changelog exists", () => {
    changelog = {
      releases: [
        { version: '2026.12.5', date: '', features: ['x'], fixes: [] },
      ],
      more: false,
    };
    render(<HelpMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /What's new/ }));
    expect(open).toHaveBeenCalledWith('help.whatsNew');
  });
});
