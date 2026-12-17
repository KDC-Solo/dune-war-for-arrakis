// "Keep screen awake" setting (More sheet): holds a Screen Wake Lock while the app is open, so the
// iPad / laptop doesn't dim and lock mid-game. Supported by Safari 16.4+ (iPadOS home-screen apps
// from 18.4) and Chromium. The browser drops the lock whenever the app is hidden (switching apps,
// locking the device), so it is re-requested when the app becomes visible again, and on the next
// tap if the browser wanted a user gesture. Remembered on this device.

import { useEffect, useState } from 'react';

const KEY = 'dwfa.keepAwake';

type Sentinel = { released: boolean; release: () => Promise<void>; addEventListener: (t: 'release', f: () => void) => void };
type WakeNav = Navigator & { wakeLock?: { request: (type: 'screen') => Promise<Sentinel> } };

export function wakeLockAvailable(): boolean {
  return typeof navigator !== 'undefined' && !!(navigator as WakeNav).wakeLock;
}

export function readKeepAwake(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveKeepAwake(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* private mode: still applies for this visit */
  }
}

/** Holds the wake lock while `on`. Returns whether the lock is currently held. */
export function useKeepAwake(on: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on || !wakeLockAvailable()) return;
    let sentinel: Sentinel | null = null;
    let cancelled = false;
    let pending = false;
    const acquire = async () => {
      if (cancelled || pending || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      pending = true;
      try {
        const s = await (navigator as WakeNav).wakeLock!.request('screen');
        if (cancelled) {
          void s.release();
          return;
        }
        sentinel = s;
        setHeld(true);
        s.addEventListener('release', () => setHeld(false));
      } catch {
        setHeld(false); // refused (no gesture yet, low battery…): retried on the next tap
      } finally {
        pending = false;
      }
    };
    const onVisible = () => void acquire();
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('pointerdown', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('pointerdown', onVisible);
      if (sentinel && !sentinel.released) void sentinel.release();
      setHeld(false);
    };
  }, [on]);
  return held;
}
