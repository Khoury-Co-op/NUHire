'use client';

import { useEffect } from 'react';

/**
 * Calls `poll` every `intervalMs` while `active` and the tab is visible. It
 * pauses while the tab is hidden, so a page left open in the background does
 * not keep asking, and polls at once when the tab is shown again.
 */
export function usePollWhileVisible(active: boolean, poll: () => void, intervalMs: number): void {
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      timer ??= setInterval(poll, intervalMs);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        poll();
        start();
      }
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [active, poll, intervalMs]);
}
