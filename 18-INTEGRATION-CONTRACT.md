# 18 — Parallel integration contract (freeze in foundation)

This file augments 03 and 14. The foundation agent creates exact TypeScript contracts before feature branches. One Vite app, one Node/Express server, same-origin SSE. `shared/` is canonical types/validators; `src/app/` is integration and composition. Avoid duplicated status enums, mock services, extra state managers or separate applications.

## Folder ownership and UI seam
```
shared/                        # domain, network schemas; foundation/lead
src/app/                       # route/controller composition; foundation/lead
src/ui/                        # Antigravity only: tokens, primitives, screens
src/features/cameras/          # Codex Core
src/features/detection/        # Codex Core
src/features/equipment/        # Codex Core
src/features/occupancy/        # Codex Core
src/features/owner/            # Codex Core controller/insights
src/features/workout/          # Codex Routing
src/features/home/             # Codex Routing P1
server/                        # Codex Core after foundation
```
Foundation chooses exact exported types, imports, and a compileable scaffold. Use named exports and one documented interface per page. UI components accept typed view-model props and callbacks; they do not fetch, run CV, write relay, or compute recommendations. Integration binds real controllers. Core owns canvas/video surfaces or supplies a ReactNode slot for preview and zone drawing; Antigravity styles its containing layout, not video geometry. UI branch can use a clearly labeled local fixture harness in `src/ui/preview/` only; no fixture becomes a default production route. Foundation provides a route or dev-only toggle for it; integration removes/guards it.

Suggested signatures (foundation refines once):
```ts
interface OwnerViewProps {
  gymName: string; mode: Snapshot['mode']; connected: boolean;
  machines: PublicMachine[]; cameras: CameraViewModel[];
  utilization: ObservedUtilization[]; events: EquipmentEvent[];
  onAddCamera: () => void; onEditZones: (cameraId: string) => void;
  onSelectEquipment: (equipmentId: string) => void;
  onManualReport: (equipmentId: string, status: 'available'|'occupied') => void;
}
interface MemberViewProps {
  gymName: string; connection: 'live'|'stale'|'offline'; mode: Snapshot['mode'];
  machines: PublicMachine[]; plan: WorkoutPlan | null;
  recommendation: RerouteProposal | null;
  onCreatePlan: (input: PlanInput) => void;
  onApplyReroute: (proposalId: string) => void;
  onStart: (exerciseId: string) => void; onComplete: (exerciseId: string) => void;
  onLock: (exerciseId: string, locked: boolean) => void;
}
```
`CameraViewModel` includes source mode, health, mapped zone IDs and a preview ReactNode (private owner UI only). `ObservedUtilization` includes known seconds, occupied seconds, unknown seconds and utilization null when no samples. `WorkoutPlan` preserves state, prerequisites, rest/locks and timestamps. `RerouteProposal` includes old/new remaining order, human-readable reason and snapshot revision. Validate proposal against latest snapshot before apply; stale proposals re-evaluate. If auto-rerouting enabled by user, only pending eligible items change; show reason and allow undo if still valid. Default is live recommendation + explicit Apply Change matching approved UI; never auto-start exercises.

## Acceptance sequence
1. Foundation demo fixture crosses server SSE to phone. No actual camera needed for this plumbing test; explicitly fixture.
2. Core publishes validated sanitized equipment snapshot; unique IDs, fresh observations, stale unknown, no video sent to phone.
3. Routing accepts `Snapshot` as input; deterministic tests for reroute/blocked/locks/in-progress/stale; no mock network.
4. UI compiles against contracts and all actions invoke callbacks. Integrated app replaces all fixture props with real state. Owner stats computed from session data; no fabricated charts or member count.
5. Real iPhone on private LAN receives update; proposal updates and Apply Change commits; progress persists on reconnect. Physical tests require human confirmation.

Contract changes must be approved by lead and communicated with new SHA; no feature agent silently adds shared exports. If necessary serialize branches rather than invent adapters.

## Frozen foundation exports (authoritative over illustrative signatures above)
- `shared/api.ts`: statusSchema, modeSchema, publicMachineSchema, machinesSchema, analyzerSnapshotSchema, snapshotSchema, heartbeatSchema/healthSchema, ageMachines; types MachineStatus, Mode, PublicMachine, AnalyzerSnapshot, Snapshot, Heartbeat, Health, PublishReceipt, ApiError. Timing constants: producer TTL 6000ms, observation TTL 5000ms, publish interval 2000ms, SSE heartbeat 5000ms, client timeout 10000ms. protocolVersion=1, producerSessionId+sequence on writes; producerAgeMs on reads. Conflict is UNKNOWN per Manus audit.
- `shared/domain.ts`: Equipment, Camera, Zone, Rect, Observation, EquipmentState, ManualReport, OccupancyThresholds, EquipmentEvent, ObservedUtilization, Exercise, WorkoutPlan, PlanInput, WorkoutTemplate, RerouteProposal, HomeEquipment/HomeSpace, EquipmentConfig; rect/config/manual/plan/exercise validators.
- `shared/views.ts`: ConnectionState, CameraViewModel, OwnerViewProps, MemberViewProps. Exact source definitions supersede examples. Owner uses connection (not connected boolean), setup slot, remove/reset actions. Member includes templates/error/nowMs. UI exports named OwnerView and MemberView. Import `shared/index.ts` or specific module; use .js import extensions.
- Core should export `useOwnerController` from `src/features/owner/useOwnerController.tsx`, accepting `{snapshot: Snapshot|null, connection: ConnectionState}` and returning OwnerViewProps. The setup slot contains functional registry/camera/token/zone controls, and camera preview slots preserve video geometry. Core supplies honest default/empty values.
- Routing should export `useMemberController` from `src/features/workout/useMemberController.ts`, accepting `{snapshot: Snapshot|null, connection: ConnectionState}` and returning MemberViewProps. UI owns screen layout and may switch its Today/Workout/Plan subviews internally. No app composition edits on feature branches.
- `/__preview` dynamically imports `src/ui/preview/Preview.tsx` only in Vite DEV. UI may expand local labeled fixtures here; no production fixture route or network mock.
- `src/app/useSnapshot.ts` provides validated snapshot/connection/error. Plans remain local to Routing and survive transport interruption.
- COCO-SSD and TFJS are pinned. Reliable libraries/APIs/services are allowed with lead coordination; avoid unexpected paid usage and keep camera footage local. The lead approved qrcode-generator 2.0.4 (MIT, no runtime dependencies) for local QR generation.

The lead/user authorization permits routine commits/PRs/merges without manual approval. Public source was explicitly requested on 10 December 2026; secrets/footage remain excluded. Antigravity and feature agents must retain their separate file ownership.

## Minimal local Home mode (lead-approved integration extension)
`MemberViewProps.homeSetup?: { inventory: HomeEquipment[]; space: HomeSpace }` exposes local self-reported setup only; no API/SSE changes. `onCreatePlan` with Home `PlanInput` creates a filtered curated plan, or explicitly updates setup/time for the current unfinished Home plan without replacing exercises or progress. Home recommendations validate local plan revision and current setup; they work offline. Gym freshness requirements remain unchanged. The demo supports one active workout at a time and labels this limit; separate versioned gym/home storage keys prevent cross-mode overwrites, but switching an unfinished workout is unavailable. Missing inventory blocks pending requirements; no unapproved exercise substitutions are offered.

## MVP journey additions approved by lead
`shared/gym.ts` validates gym identity, membership and FitnessProfile. Local server persistence stores gym/member records under ignored `server/local-data/`; client workout logs remain local. Optional MemberView profile/history/set/substitution fields preserve existing consumers. `/api/gym`, `/api/join`, `/api/me`, `/api/members` support the minimal local journey. Owner writes require loopback same-origin authorization; member profile writes require their opaque session token. Optional one-still `/api/local/vision` is disabled unless explicitly configured. AI suggestions never write occupancy or silently create mapping.
