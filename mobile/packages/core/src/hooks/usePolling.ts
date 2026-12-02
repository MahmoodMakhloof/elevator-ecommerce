/**
 * Runs `fn` every `ms` while enabled and the app is in the foreground — e.g.
 * refresh offers on an open request. Pauses in the background to save data
 * and battery; never overlaps runs on a slow network.
 */

import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

export function usePolling(fn: () => Promise<unknown> | unknown, ms: number, enabled = true): void {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled || ms <= 0) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    let inFlight = false;

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        await fnRef.current();
      } catch {
        // Polling is opportunistic; the screen shows errors from its main load.
      } finally {
        inFlight = false;
      }
    };
    const startTimer = () => {
      if (!timer) timer = setInterval(tick, ms);
    };
    const stopTimer = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    if (AppState.currentState === 'active') startTimer();
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      if (s === 'active') {
        void tick(); // catch up right away when the user comes back
        startTimer();
      } else {
        stopTimer();
      }
    });
    return () => {
      stopTimer();
      sub.remove();
    };
  }, [ms, enabled]);
}
