import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GuiViewer3D } from './autodesk.js';
import { crossfadeTheme } from './themeCrossfade.js';

function viewerWith(shot?: GuiViewer3D['getScreenShot']) {
  const container = document.createElement('div');
  const canvas = document.createElement('canvas');
  container.appendChild(canvas);
  return {
    container,
    canvas,
    getScreenShot: shot,
  } as unknown as GuiViewer3D;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('crossfadeTheme', () => {
  it('applies at once when the viewer cannot take a screenshot', () => {
    const apply = vi.fn();
    crossfadeTheme(viewerWith(), apply);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('covers the canvas with the old frame, applies, then removes the cover', () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    const viewer = viewerWith((_w, _h, done) =>
      done('data:image/png;base64,AA'),
    );
    crossfadeTheme(viewer, apply);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(viewer.container?.querySelector('img')).not.toBeNull();
    vi.runAllTimers();
    expect(viewer.container?.querySelector('img')).toBeNull();
  });

  it('applies after a timeout when the screenshot never arrives', () => {
    vi.useFakeTimers();
    const apply = vi.fn();
    crossfadeTheme(
      viewerWith(() => {}),
      apply,
    );
    expect(apply).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(apply).toHaveBeenCalledTimes(1);
  });
});
