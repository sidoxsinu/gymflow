# 06 — Workout planning and dynamic routing

## Product rule
This is a constraint-aware scheduler, not a trainer or an unrestricted AI exercise generator. Users choose or customize a curated routine, duration and exercise order. The system rearranges *eligible pending* exercises to reduce avoidable waits while respecting constraints. Availability is advisory, not a reservation.

## Data
Exercise instance: id, name, originalIndex, compatible machine IDs or home requirements, estimated duration, sets, user-selected rest, prerequisites, locked order/group, state (pending/in-progress/completed), actual started/completed timestamps, optional approved alternatives. Plan: mode gym/home, duration budget, start time, revision, list. Store plan/progress locally on phone with versioned schema; never send personal health data to owner. One exercise instance can use one of multiple suitable machines; preserve user-selected substitution restrictions. Curated alternatives are examples and must be confirmed by user; no assertion of equivalent training effect.

## Algorithm (P0)
1. Keep completed history and current exercise fixed. Never interrupt current exercise on occupancy updates. Honor rest, explicit order locks, prerequisite DAG, time budget and warmup/cooldown locks if supplied. Prevent cycles in editor.
2. Compute pending eligible exercises. For each, choose a compatible equipment ID with fresh AVAILABLE state. UNKNOWN is not available; OCCUPIED may be deferred. Bodyweight items do not require a machine, but only if plan includes them. Do not silently skip or change sets, load or rest.
3. Rank eligible candidates: confirmed ready before blocked; minimal deviation from original order then deterministic tie-break by ID. For P0 no fabricated availability ETA. Show recommended next plus reason (e.g. Bench press appears occupied; cable row moved earlier). Offer a human verification path for unknown states. Build displayed pending order via stable topological ordering, marking deferred items. Do not pretend all displayed future stations will still be available.
4. If no eligible confirmed-ready exercise: show wait / verify / choose approved alternative; don't automatically start anything. If remaining budget insufficient, warn; user decides whether to end or change plan.
5. Recompute on occupancy revision, plan edits, completion and rest expiry. Debounce noisy revisions, do not reorder repeatedly when equivalent. Route changes visible on iPhone, no manual refresh. If connection stale, show last-known timestamps, pause live recommendations, allow manual workout logging.
6. Start/Complete/Undo actions explicit; keep local elapsed timer derived from timestamps, not interval counts. On refresh restore safely. No cross-user booking guarantee.

## Demonstration fixture
Plan: Bench press (M001, 5 min), Cable row (M003, 5 min), Leg press (M002, 6 min), rest as selected. Initially all known free; bench first. Occupy M001: recommend cable row. Start cable row, free M001: preserve current exercise; on complete recommend bench. Disconnect all cameras: no confirmed live ready equipment. M004 blind spot manual report only. Use actual computed sequence and explain why.

## P1 comparison (optional)
Create deterministic synthetic occupation intervals and identical workloads for fixed-order vs adaptive policies. Simulate time ticks or events: each policy waits until an eligible machine is available, exercise durations and rests fixed, no hidden knowledge of future occupancy in adaptive policy. Report completed items, actual simulated waiting and elapsed time, horizon/assumptions; no real-world savings claim. Do not compare different workouts or workloads. No optimization claim until tested.

## v3 application semantics
Compute a fresh recommendation on meaningful fused state changes. Default UI shows proposal and requires Apply Change; commit only if current revision and constraints permit. Preserve current and completed items; no automatic start, no automatic removal of planned sets. Optional user-enabled auto-apply can be deferred. The proposal and reason must update live even before confirmation.

Manus audit clarification: stale, obstructed, unreliable and conflicting evidence is UNKNOWN and is never a confirmed-ready resource. Preserve selected equipment alternatives, locks, sets, rest and other user preferences across reconnect and reroute. The member's workout outcome is the product's primary journey, not an occupancy-only screen. T27/T30 in 08 cover these invariants.
