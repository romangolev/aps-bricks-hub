import { afterEach, describe, expect, it } from 'vitest';
import { readSceneBackground } from './sceneBackground.js';

function setTokens(graphite: string, canvas: string) {
  document.documentElement.style.setProperty('--color-graphite', graphite);
  document.documentElement.style.setProperty('--color-void', canvas);
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('readSceneBackground', () => {
  it('reads six digit hex tokens', () => {
    setTokens('#131416', '#0b0c0e');
    expect(readSceneBackground()).toEqual([19, 20, 22, 11, 12, 14]);
  });

  it('reads the three digit hex a minifier produces', () => {
    setTokens('#fff', '#f5f6f8');
    expect(readSceneBackground()).toEqual([255, 255, 255, 245, 246, 248]);
  });

  it('reads rgb tokens', () => {
    setTokens('rgb(255, 255, 255)', 'rgb(245 246 248)');
    expect(readSceneBackground()).toEqual([255, 255, 255, 245, 246, 248]);
  });

  it('falls back to the dark colours for an unknown value', () => {
    setTokens('oklch(1 0 0)', '');
    expect(readSceneBackground()).toEqual([19, 20, 22, 11, 12, 14]);
  });
});
