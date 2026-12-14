import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEMO_TRAIL } from '../../shared/demo.js';
import { useRevealTrail } from './TreePanel.js';

describe('useRevealTrail', () => {
  it('reveals the demo folder only until a model trail has been shown', () => {
    const { result, rerender } = renderHook(
      ({ trail }: { trail?: string[] }) => useRevealTrail(trail, true),
      { initialProps: {} },
    );
    expect(result.current).toBe(DEMO_TRAIL);
    rerender({ trail: ['h', 'p'] });
    expect(result.current).toEqual(['h', 'p']);
    rerender({});
    expect(result.current).toBeUndefined();
  });

  it('reveals nothing outside a demo session', () => {
    const { result } = renderHook(() => useRevealTrail(undefined, false));
    expect(result.current).toBeUndefined();
  });
});
