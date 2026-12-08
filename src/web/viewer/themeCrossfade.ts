import type { GuiViewer3D } from './autodesk.js';

const FADE_MS = 320;
const SHOT_TIMEOUT_MS = 250;

function motionReduced(): boolean {
  return (
    document.documentElement.dataset.reducedMotion === 'true' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

let activeCover: HTMLImageElement | null = null;

export function crossfadeTheme(viewer: GuiViewer3D, apply: () => void): void {
  const container = viewer.container;
  const canvas = viewer.canvas;
  if (!viewer.getScreenShot || !container || !canvas || motionReduced()) {
    apply();
    return;
  }
  let settled = false;
  const run = (url?: string) => {
    if (settled) return;
    settled = true;
    if (!url) {
      apply();
      return;
    }
    activeCover?.remove();
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    const cover = document.createElement('img');
    activeCover = cover;
    cover.src = url;
    cover.alt = '';
    cover.setAttribute('aria-hidden', 'true');
    Object.assign(cover.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '1',
      opacity: '1',
      transition: `opacity ${FADE_MS}ms ease`,
    });
    container.appendChild(cover);
    apply();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        cover.style.opacity = '0';
        window.setTimeout(() => {
          cover.remove();
          if (activeCover === cover) activeCover = null;
        }, FADE_MS + 80);
      }),
    );
  };
  const timer = window.setTimeout(() => run(), SHOT_TIMEOUT_MS);
  try {
    viewer.getScreenShot(canvas.clientWidth, canvas.clientHeight, (url) => {
      window.clearTimeout(timer);
      run(url);
    });
  } catch {
    window.clearTimeout(timer);
    run();
  }
}
