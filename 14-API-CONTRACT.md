# 14 — Minimal shared API contract

Use JSON with runtime schema validation (Zod or small explicit validators). Same-origin Express; no raw footage sent. Names below illustrative, keep client/server consistent.

| Route | Caller | Behavior |
|---|---|---|
| GET /api/health | Both | `{sessionId, serverTime, analyzerOnline}` |
| GET /api/snapshot | Both | Latest sanitized snapshot, unknown if stale |
| GET /api/events | Both | SSE `snapshot` events and `heartbeat` events; initial snapshot |
| POST /api/analyzer/snapshot | Mac only | Token-authenticated validation and publication; returns assigned revision |
| GET /api/owner/insights | Owner only | Optional authenticated bounded aggregate; owner can instead compute locally |

```ts
type Status = 'available'|'occupied'|'unknown';
type Mode = 'live'|'recorded'|'mixed-demo'|'simulated';
interface PublicMachine {
  id: string; name: string; category: string; location?: string;
  status: Status; conflict: boolean; reason: string;
  source: 'camera'|'manual'|'none'|'mixed';
  lastObservedAgeMs: number|null;
}
interface Snapshot {
  sessionId: string; revision: number; serverTime: number;
  analyzerOnline: boolean; mode: Mode; machines: PublicMachine[];
}
// POST body is same machine array + mode and producer session; relay owns revision/time.
```

No device IDs, raw camera URLs, tokens, images, detection boxes, personal information in member responses. Validate unique machine IDs and enum values, size <= 100 machines / 64KB, bounded strings, no arbitrary HTML; reject invalid input with 400, unauthorized 401, no raw request logging. Use `Cache-Control: no-store` for snapshot, heartbeat producer separately or same snapshot. Server marks stale unknown even if no new POST arrives; phone never treats stale green as confirmed ready. Persist only non-sensitive local config; server restart begins with unknown and new session ID. The analyzer UI may have richer private state than the member API.
