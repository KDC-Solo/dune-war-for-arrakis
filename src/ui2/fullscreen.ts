// True full screen via the Fullscreen API. iPadOS Safari supports it (webkit-prefixed before
// 16.4), including home-screen web apps, and hides the status bar while it's on. iPhone Safari
// only allows video full screen, so callers hide the toggle when it isn't available. The manifest
// `display: "fullscreen"` is ignored on iOS, so this is the only way to drop the status bar.

import { useEffect, useState } from 'react';

type WebkitDoc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type WebkitEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

const doc = () => document as WebkitDoc;

export function fullscreenAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  return !!(doc().fullscreenEnabled || doc().webkitFullscreenEnabled);
}

export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return !!(doc().fullscreenElement || doc().webkitFullscreenElement);
}

/** Must run inside a tap handler (user gesture). Resolves false if the browser refused. */
export async function toggleFullscreen(): Promise<boolean> {
  try {
    if (isFullscreen()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else await doc().webkitExitFullscreen?.();
    } else {
      const el = document.documentElement as WebkitEl;
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else await el.webkitRequestFullscreen?.();
    }
    return true;
  } catch {
    return false;
  }
}

/** Tracks full-screen state (the user can also leave with the system ✕ or by switching apps). */
export function useFullscreen(): { available: boolean; on: boolean } {
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => {
    const sync = () => setOn(isFullscreen());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);
  return { available: fullscreenAvailable(), on };
}
