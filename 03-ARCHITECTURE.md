# 03 — Technical Architecture

## MVP topology

```mermaid
flowchart LR
 A[Mac camera] --> S[Camera source adapter]
 B[Spare camera or Continuity iPhone] --> S
 C[Local video file] --> S
 S --> D[Shared person detector]
 D --> Z[Per-camera zone observations]
 Z --> F[Equipment-ID fusion and state machine]
 M[Expiring manual report] --> F
 F --> O[Owner dashboard]
 F --> N[Node LAN state relay]
 N --> R[Workout optimizer on iPhone]
 R --> U[Member Safari app]
 H[Home inventory P1] --> R
 F --> E[In-memory transition events]
 L[Versioned local configuration] --> Z
 L --> R
```

React + TypeScript + Vite, Tailwind CSS (or plain CSS if setup delays), TensorFlow.js with `@tensorflow-models/coco-ssd` (lightweight model), HTML video + Canvas/SVG, Vitest for pure logic tests. Analyzer browser runs on localhost; a small Node/Express LAN relay is required for P0 phone sync. Serve the built React app and JSON/SSE endpoints on port 8787; Vite dev proxy is optional. Use one server/origin and relative API URLs. Open Mac http://localhost:8787/owner and iPhone http://MAC_LAN_IP:8787/workout. Use a trusted private network for HTTP demo only; member view does not access camera. Native RTSP is not a browser input; production adapter/gateway is separate. No internet/API dependence after model assets are fetched and local availability is verified.

## Suggested source structure

```text
src/
  app/                  # navigation and shared state
  components/           # reusable UI primitives
  features/
    cameras/            # source adapters, camera preview, lifecycle
    equipment/          # registry, zone editor
    detection/          # shared model and frame scheduler
    occupancy/          # zone matching, fusion, status reducer
    workout/            # plans, optimizer, member view
    home/               # optional home inventory and substitutions
    owner/              # dashboard and event log
    demo/               # explicit simulation (P1)
  domain/               # shared types, pure functions
  storage/              # validated versioned local config
  test/                 # fixtures and unit tests
server/                 # local relay, snapshots, SSE, heartbeat
shared/                 # network schemas and domain types
```

## Domain model (illustrative TypeScript)

```ts
type SourceMode = 'live' | 'recorded' | 'simulated';
type CameraHealth = 'starting' | 'online' | 'offline' | 'degraded';
type MachineStatus = 'available' | 'occupied' | 'unknown';
type ZoneEvidence = 'present' | 'empty' | 'unknown';
type Rect = { x: number; y: number; w: number; h: number }; // normalized [0,1]
interface Camera { id: string; name: string; mode: SourceMode; deviceId?: string }
interface Equipment { id: string; name: string; category: string; location?: string }
interface Zone { id: string; cameraId: string; equipmentId: string; rect: Rect; enabled: boolean }
interface Observation {
  zoneId: string; cameraId: string; equipmentId: string;
  evidence: ZoneEvidence; observedAtMs: number; mode: SourceMode;
  score?: number; // detector evidence, not calibrated occupancy probability
  reason: string;
}
interface EquipmentState {
  equipmentId: string; status: MachineStatus; sinceMs: number;
  updatedAtMs: number; lastKnown?: { status: 'available'|'occupied'; atMs: number };
  sourceModes: (SourceMode|'manual')[]; conflict: boolean; reason: string;
  activeZoneIds: string[];
}
interface ManualReport {
  equipmentId: string; status: 'available'|'occupied';
  createdAtMs: number; expiresAtMs: number; reason: string;
}
interface Exercise {
  id: string; name: string; eligibleEquipmentIds: string[];
  durationSec: number; prerequisites: string[]; earliestStartMs?: number;
  fixedOrder?: boolean; state: 'pending'|'in-progress'|'completed';
}
```

Use an injected monotonic clock for runtime state and tests (e.g. performance.now); record wall-clock timestamps separately for display/export. On reload clear observations/manual reports and re-establish freshness. Treat browser device IDs as hints only; they may change. File object URLs are transient. Unique machine IDs are stable; validate config references, normalized geometry, bounds, nonnegative durations and acyclic dependencies. Duplicate camera/zone mapping to one machine is allowed across distinct cameras.

## Frame pipeline

- Load ONE model instance; reuse across sources. Try supported WebGL backend, fall back to CPU or another tested backend if needed. Show model loading/error explicitly.
- Schedule round-robin inference; no overlapping inference calls on same model. Use latest available frame, skip if source not ready, avoid queues. Begin ~2–5 detections/sec per camera at 640x480 or 640x360 and adjust based on measured performance. Camera playback FPS and inference FPS are distinct.
- Only process fresh frames. Use frame callbacks or video currentTime progression plus health checks; a frozen/repeated frame must become stale. On file loop/reset clear observations and label RECORDED.
- Filter class `person`; configurable minimum detection score 0.60. Normalize boxes against actual input video dimensions. Use the correct transform for object-fit/letterbox/mirroring; avoid CSS/video coordinate mismatch. Render overlays without storing images.
- Dispose media streams, timers, object URLs and model resources on teardown. No audio capture. Catch errors and invalidate affected observations.

## State boundaries

Keep raw detections ephemeral; pure occupancy and routing functions independent of React/video. Publish fused state only on transition or changed evidence (UI health updates throttled). Stable equipment identity is not person re-identification. A person can be in multiple camera detections; do not count people by summing camera feeds.

Config localStorage key `gymflow.config.v1`; schema validation, migration/reset on incompatible data. Persist only machine registry, zone geometry and generic exercise plan, optional source labels. Do not store camera credentials, video, person identifiers or sensitive member information. Runtime events in memory; optional anonymous aggregate export if P1.

## Network relay (P0)

See `12-DEVICE-SYNC.md` for routes, freshness, session handling and security. The Mac analyzer owns observation and fusion state; the server validates and fans out sanitized equipment metadata. Member plans and progress are local to each phone. Keep the owner page open and prevent sleep during demo.

## Optional production topology

Authorized DVR/NVR or IP camera -> gym LAN gateway (e.g. go2rtc) -> edge inference -> occupancy events only -> authenticated backend -> owner/member clients. This requires vendor compatibility, credential management, network security, roles, retention policy and real footage validation. Keep it out of the MVP unless a verified stream is available.

## v3 parallel boundaries
`18-INTEGRATION-CONTRACT.md` is authoritative for folder ownership, view-model interfaces and integration. Foundation freezes types before branches. Antigravity builds `src/ui` only; Codex owns controllers, server, state, video surfaces and final wiring. Use one lockfile and one repo; no parallel agents modifying shared files.
