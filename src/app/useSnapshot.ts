import { useEffect, useState } from 'react';
import { heartbeatSchema, snapshotSchema } from '../../shared/api.js';
import type { Snapshot } from '../../shared/api.js';
import type { ConnectionState } from '../../shared/views.js';
import { acceptSnapshot, deriveConnection } from './connection.js';
import type { SnapshotReceipt } from './connection.js';
import { useDemoMeasurement } from './useDemoMeasurement.js';

export interface SnapshotConnection { snapshot: Snapshot | null; connection: ConnectionState; error: string | null }
export function useSnapshot(): SnapshotConnection {
  const [view, setView] = useState<SnapshotConnection>({ snapshot: null, connection: 'offline', error: null });
  useDemoMeasurement(view.snapshot);
  useEffect(() => {
    let receipt: SnapshotReceipt | null = null;
    let lastTransportAt: number | null = null;
    let transportOpen = false;
    let error: string | null = null;
    let source: EventSource | null = null;
    let request: AbortController | null = null;
    let generation = 0;
    let stopped = false;
    function update() {
      if (!stopped) setView({ ...deriveConnection(receipt, lastTransportAt, transportOpen, performance.now()), error });
    }
    function receive(data: unknown) {
      const parsed = snapshotSchema.safeParse(data);
      if (!parsed.success) throw new Error('Invalid relay data; live state disabled');
      const now = performance.now();
      receipt = acceptSnapshot(receipt, parsed.data, now);
      lastTransportAt = now;
      transportOpen = true;
      error = null;
      update();
    }
    async function connect() {
      const current = ++generation;
      source?.close();
      request?.abort();
      request = new AbortController();
      transportOpen = false;
      update();
      const pendingRequest = request;
      const timeout = setTimeout(() => pendingRequest.abort(), 5_000);
      try {
        const response = await fetch('/api/snapshot', {
          cache: 'no-store', signal: request.signal,
        });
        if (!response.ok) throw new Error('Relay snapshot unavailable');
        const data: unknown = await response.json();
        if (stopped || current !== generation) return;
        receive(data);
      } catch {
        if (stopped || current !== generation) return;
        error = 'Relay unavailable. Reconnecting automatically.';
        transportOpen = false;
        update();
      } finally {
        clearTimeout(timeout);
      }
      if (stopped || current !== generation) return;
      // Start after GET finishes so an old GET cannot overwrite a new server session.
      source = new EventSource('/api/events');
      source.addEventListener('snapshot', (event: MessageEvent<string>) => {
        if (current !== generation) return;
        try { receive(JSON.parse(event.data) as unknown); }
        catch { transportOpen = false; error = 'Invalid relay data; awaiting recovery'; update(); }
      });
      source.addEventListener('heartbeat', (event: MessageEvent<string>) => {
        if (current !== generation) return;
        try {
          const heartbeat = heartbeatSchema.parse(JSON.parse(event.data));
          if (receipt?.snapshot.sessionId !== heartbeat.sessionId || receipt.snapshot.revision < heartbeat.revision) {
            void connect(); return;
          }
          lastTransportAt = performance.now();
          transportOpen = true;
          update();
        } catch { transportOpen = false; error = 'Invalid relay heartbeat'; update(); }
      });
      source.onerror = () => {
        if (current !== generation) return;
        transportOpen = false;
        error = 'Connection interrupted. Reconnecting automatically.';
        update();
      };
    }
    function resume() { if (document.visibilityState === 'visible') void connect(); }
    void connect();
    const timer = setInterval(update, 250);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    return () => {
      stopped = true; generation++;
      source?.close(); request?.abort(); clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    };
  }, []);
  return view;
}
