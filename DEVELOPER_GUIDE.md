# Developer guide

## Architecture and ownership
One React/Vite/TypeScript app, one Express REST/SSE relay, no database/cloud service. `shared/api.ts` contains canonical network schemas/constants; `shared/domain.ts` contains config/workout models; `shared/views.ts` contains presentation contracts. Named exports via `shared/index.ts`; use `.js` import suffixes for compiled Node compatibility.

`src/app/` is lead-owned composition and connection recovery. Antigravity owns `src/ui/` (OwnerView, MemberView, tokens, dev preview). Core owns `src/features/{cameras,detection,equipment,occupancy,owner}/` and `server/`. Routing owns `src/features/{workout,home}/`. Core supplies private media/setup ReactNode slots; UI invokes callbacks, never fetches, computes routing, handles credentials or changes video geometry. Feature controllers are wired by integration.

## Run/config/auth
Build writes `dist/client`, `dist/server`, and server-used shared modules. Start loads ignored .env and binds 0.0.0.0:8787. Dev runs watched relay plus local Vite proxy. ANALYZER_TOKEN is required; `npm run env:init` creates it privately. PORT/VITE_PORT avoid worktree collisions. See README for commands.

Bearer authorization precedes body parsing. Constant-time hash comparison, strict allowlisted JSON, 64KB/100-machine limits, no CORS, and bounded SSE clients/history protect the demo relay. Read endpoints intentionally share sanitized equipment state on the private LAN. HTTP is not encrypted or production role authentication. No video, device IDs, camera URLs, tokens, boxes or member history enter the member API. CSP currently permits same-origin model requests only; Core must use local model assets or request a narrow documented download exception through integration. Owner token entry stays in memory only.

## Network and data contracts
- GET /api/health: protocolVersion, sessionId, revision, serverTime, analyzerOnline, producerAgeMs.
- GET /api/snapshot: health fields plus mode and canonical machines.
- GET /api/events: named snapshot and heartbeat events; current snapshot on every connection.
- POST /api/analyzer/snapshot: protocolVersion=1, producerSessionId, increasing sequence, mode, machines. Response: server session/revision/time. Errors: 400 invalid, 401 unauthorized, 409 session/sequence conflict, 413 oversized, 415 format.

Machine metadata is id/name/category/location, status/conflict/reason/source and lastObservedAgeMs. Extra fields are rejected. Conflict and evidence age >=5s become UNKNOWN. Full producer heartbeat every 2s must report honest evidence ages (including age since the last valid manual-report evaluation; Core enforces manual expiry). Producer expires at 6s; server tick emits expiry without new writes. SSE heartbeat every 5s; client transport timeout 10s. Monotonic receipt-relative timing avoids phone/server clock assumptions. Server restart clears runtime state and changes session ID. Another producer can take over only after six idle seconds.

`useSnapshot()` fetches then subscribes, ignores older same-session revisions, resets on server restart, and fetches on visibility/online resume. Teardown closes requests/streams/timers. Offline or stale presentation masks old green state. Member progress belongs to the local Routing controller, not the network hook.

Versioned config validates IDs, references and rectangles. WorkoutPlan retains original order, locks, prerequisites, sets/reps/rest and state timestamps. Proposals carry plan revision plus snapshot session/revision. Recommendations update automatically; Apply Change is the default commitment action. Core and Routing are implemented in their assigned feature folders. Integration lazy-loads owner/member routes, keeping detector chunks out of the member's initial download. Presentation remains pending until the approved UI branch is complete.

Core caches the fixed official COCO-SSD model under ignored `server/model-cache/` and serves `/api/model/model.json` plus allowlisted shards. Internet is needed once for that public download; subsequent loads use local files. No camera frames are sent to that endpoint. Local inference initialized successfully in Chrome during integration; actual camera detection is not yet verified. Model chunks trigger Vite's >500KB warning; they are loaded only when the owner explicitly starts/retries detection, not on the member path.

Owner registry normalization omits blank optional locations and rejects unpublishable names before replacing working configuration. Valid edits invalidate old evidence even when local storage fails. Sources/observations are cleared on stop, seek, reload or failure. Metrics accumulate canonical equipment intervals independently of the bounded event list. Unknown/conflicting evidence contributes no confirmed availability.

UI integration detail: `RerouteProposal.blocked` describes start eligibility. If an exercise is already active, a changed pending order can still be applied while preserving that exercise. Show Apply Change for a changed proposal with live connection and let the controller validate; do not claim success if its error changes. Controller mutations are synchronous with rendered state updates; use actual plan revision/order as confirmation.

## Dependencies
Exact versions/one lockfile. Registry and APIs verified during foundation. React/DOM 19.3.1, Vite 8.4.2, Express 5.3.0, Zod 4.6.7, Vitest 5.1.2, ESLint 10.16.0 and TypeScript 6.0.3. TS7 is deferred because typescript-eslint 8.75.0 declares <6.1 support. Runtime/tooling packages are MIT, TypeScript Apache-2.0. COCO-SSD 2.2.3 and TFJS 4.22.0 (Apache-2.0) are pinned for Core without another dependency edit. No inference is claimed yet. Native Vite JSX support avoids an extra plugin.

API references: [Vite](https://vite.dev/guide/), [Express](https://expressjs.com/en/5x/api/), [Zod](https://zod.dev/api), [Vitest](https://vitest.dev/guide/), [typescript-eslint](https://typescript-eslint.io/getting-started/), [COCO-SSD](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd).

## Verification/limitations
Tests cover schema bounds, privacy/auth, real HTTP/SSE/timers, canonical IDs, conflict/freshness, sessions, reconnect and basic config/plan validity. These are not camera/fusion/optimizer acceptance tests. Actual webcam, multi-camera, iPhone Safari/LAN latency and final visuals are separate gates. Local loopback latency cannot establish the 2-second iPhone target. Physical measurement uses a shared external timebase; development continues while it is pending. Keep raw footage untracked.

## Git decisions
User authorized autonomous PRs/merges after passing checks and then explicitly chose a PUBLIC repository. This supersedes original manual-approval/private instructions. Source visibility does not authorize public relay exposure. Isolate worktrees; change shared contracts/dependencies only through lead; no force push or false attribution. See 16 and handoff/GF-01.md.
