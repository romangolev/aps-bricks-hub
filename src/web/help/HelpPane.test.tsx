import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { render } from '../test/render.js';
import { HelpPane } from './HelpPane.js';

describe('HelpPane', () => {
  it('shows the version and build commit', () => {
    render(<HelpPane />);
    expect(screen.getByText('Version dev (build dev)')).toBeInTheDocument();
  });
});
