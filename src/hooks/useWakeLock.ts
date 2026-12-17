import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', cb: () => void): void;
}

/** Mantém a tela ligada durante a montagem (Screen Wake Lock API, quando disponível). */
export function useWakeLock(initial = false) {
  const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } };
  const supported = !!nav.wakeLock;
  const [wanted, setWanted] = useState(initial);
  const [active, setActive] = useState(false);
  const sentinel = useRef<WakeLockSentinelLike | null>(null);

  const acquire = useCallback(async () => {
    if (!nav.wakeLock) return;
    try {
      const s = await nav.wakeLock.request('screen');
      sentinel.current = s;
      setActive(true);
      s.addEventListener('release', () => setActive(false));
    } catch {
      setActive(false);
    }
  }, [nav.wakeLock]);

  useEffect(() => {
    if (!wanted) {
      void sentinel.current?.release();
      sentinel.current = null;
      return;
    }
    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [wanted, acquire]);

  useEffect(() => () => void sentinel.current?.release(), []);

  return { supported, active, toggle: () => setWanted((w) => !w) };
}
