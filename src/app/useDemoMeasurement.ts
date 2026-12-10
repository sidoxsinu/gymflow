import { useEffect } from 'react';
import type { Snapshot } from '../../shared/api.js';

// Explicit diagnostic URL only. Two frames allow the committed occupancy UI to paint.
export function useDemoMeasurement(snapshot: Snapshot | null) {
  const sessionId = snapshot?.sessionId;
  const revision = snapshot?.revision;
  useEffect(() => {
    const client = new URLSearchParams(location.search).get('measure');
    if (!sessionId || !revision || !['iphone', 'mac'].includes(client ?? '') || document.visibilityState !== 'visible') return;
    let second = 0;
    const controller = new AbortController();
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (document.visibilityState !== 'visible') return;
        void fetch('/api/demo/latency/receipt', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, revision, client }), signal: controller.signal }).catch(() => undefined);
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); controller.abort(); };
  }, [sessionId, revision]);
}
