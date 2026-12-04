import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionQueryKey } from '../api/hooks.js';
import {
  createTestClient,
  json,
  mockFetch,
  stubLayout,
} from '../test/mockApi.js';
import { SetupGuide } from './SetupGuide.js';

function renderGuide(close = vi.fn()) {
  const client = createTestClient();
  client.setQueryData(sessionQueryKey, {
    name: 'Sam',
    picture: null,
    appClientId: 'client-abc',
  });
  render(
    <QueryClientProvider client={client}>
      <SetupGuide close={close} />
    </QueryClientProvider>,
  );
  return close;
}

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SetupGuide', () => {
  it('shows the client id, the admin note and the sketch', () => {
    renderGuide();
    expect(screen.getByText('client-abc')).toBeInTheDocument();
    expect(screen.getByText(/Only an account admin/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Custom Integrations/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Signed in as Sam.')).toBeInTheDocument();
  });

  it('reports team hubs after Check again', async () => {
    mockFetch({
      '/api/hubs': () =>
        json([
          {
            id: 'h1',
            kind: 'hub',
            name: 'Acme',
            hubType: 'acc',
            hasChildren: true,
            viewable: false,
          },
        ]),
    });
    renderGuide();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(
        screen.getByText(/Team hubs found|Only your personal/),
      ).toHaveTextContent('Team hubs found'),
    );
  });

  it('reports personal only', async () => {
    mockFetch({
      '/api/hubs': () =>
        json([
          {
            id: 'h1',
            kind: 'hub',
            name: 'Me',
            hubType: 'personal',
            hasChildren: true,
            viewable: false,
          },
        ]),
    });
    renderGuide();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(
        screen.getByText(/Team hubs found|Only your personal/),
      ).toHaveTextContent('personal hub'),
    );
  });

  it('reports an empty hub list', async () => {
    mockFetch({ '/api/hubs': () => json([]) });
    renderGuide();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(screen.getByText(/No hubs found/)).toBeInTheDocument(),
    );
  });

  it('reports a hub list that is not provisioned', async () => {
    mockFetch({
      '/api/hubs': () =>
        json(
          { error: 'App not provisioned', code: 'app_not_provisioned' },
          403,
        ),
    });
    renderGuide();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(screen.getByText(/not added to your account/)).toBeInTheDocument(),
    );
  });

  it('reports a failed check', async () => {
    mockFetch({ '/api/hubs': () => json({ error: 'boom' }, 500) });
    renderGuide();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() =>
      expect(screen.getByText(/Could not check/)).toBeInTheDocument(),
    );
  });
});
