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
