# 08 — Acceptance and testing

Run unit tests for pure fusion/optimizer and integration tests for relay. Record manual physical test results as pass/fail/not run. No testing is claimed by this spec.

| ID | Scenario | Expected |
|---|---|---|
| T01 | Camera permission denied/model fails | Error, retry; no green inferred |
| T02 | Person enters M001 for > entry threshold | Occupied, box/zone visible |
| T03 | Passerby < threshold | No occupancy flip |
| T04 | Two views of M001 show person | One occupied machine, one interval |
| T05 | One reliable view present, another reliable view empty | UNKNOWN; conflict visible; no confirmed-ready routing |
| T06 | All views offline/frozen/stale | UNKNOWN after timeout; last-known separate |
| T07 | Empty continuous > exit threshold | Available only with reliable coverage |
| T08 | Blind spot M004 | Unknown; manual report expires to unknown |
| T09 | Manual free + reliable present | UNKNOWN; cannot turn contradictory evidence into AVAILABLE |
| T10 | Recorded input | Label always; never pass as live; mixed mode explicit |
| T11 | iPhone opens LAN URL/QR | Real Safari member UI, no camera permission |
| T12 | Occupy bench from Mac | Physical iPhone receives matching occupancy revision within 2s of server receipt, without refresh; proposal updates and preserves constraints |
| T13 | Exercise already in progress | No forced switch; completion advances |
| T14 | Prerequisite, locked item, rest active | Constraints preserved |
| T15 | All blocked / unknown | No false ready recommendation; alternatives only if allowed |
| T16 | Time budget insufficient | Warning; no silent cutting of sets/rest |
| T17 | Phone refresh / background resume | Restore local progress, fetch fresh state |
| T18 | Analyzer disconnect/relay stops | Phone stale banner, live recommendations suspended |
| T19 | Reconnect | Latest snapshot and revision; no duplicate state |
| T20 | Owner analytics known 30s occupied, 30s free, 60s unknown | 50% utilization, 50% coverage; one interval per machine |
| T21 | No known samples | Null utilization; no fabricated 0% |
| T22 | Malformed or unauthorized analyzer write | Reject; member cannot modify occupancy via UI/API |
| T23 | Inspect member API | No frames, face data, camera credentials or zone video |
| T24 | Home inventory change (P1) | Only eligible pending choices; active/completed unchanged; confirmation for alternatives |
| T25 | Replay/manual fallback | Clearly marked; reset returns fresh state |

## Release gates
P0 tests T01–T23 and T25 must be checked; report any not run. T04 may be demonstrated with explicitly labeled mixed replay if no spare camera, but do not claim synchronized multi-live validation. Test actual iPhone network before rehearsing. Measure detection latency, relay propagation and observed interval calculations; record device and conditions. No medical, biometric or savings claims. Pre-cache model assets or test internet dependence and carry local consented videos; if inference unavailable, labeled simulation only.

## v3 UI + workflow additions
- Reference comparison at 390×844 and 1440×900; no dark/neon/gradient theme, no horizontal overflow at 375px, no hidden CTA, no fake metrics.
- Live recommendation changes when occupied snapshot arrives; Apply Change validates revision, commits pending order, preserves current/completed/locks. If stale, recompute or refuse; no silent auto-start.
- Agent PR checks: owned files only, actual tests recorded, no credentials, no unmarked fixtures; integrated build and physical device gate remain distinct. Browser emulation is not physical iPhone testing.

## Manus audit acceptance additions (10 December 2026)
- T26: flagged obstruction, unreliable detections, and conflicting evidence cannot produce AVAILABLE; unrelated sufficient fresh coverage is evaluated explicitly. Core owns physical/algorithm tests; foundation tests conflicting and expired public state.
- T27: reconnect and background resume fetch current snapshot, accept new server session, reject older same-session revisions, preserve the local plan/preferences and clear stale green states.
- T28: measure T12 on actual iPhone over a private LAN, at least 10 revisions. Record phone/iOS/network, source mode, min/median/max and failures against 2 seconds. Use one external timebase (e.g. a consented recording showing Mac receipt and phone render of the same revision); do not subtract unsynchronized device clocks. No raw camera footage is needed. Keep recordings local/untracked. Loopback POST-to-SSE timing is a separate lower-scope check, never a physical pass.
- T29: inspect API and bundle: no raw frames, detection boxes, camera IDs/URLs, credentials, or personal workout history. Unauthorized owner mutation fails. Recorded fallback is visibly RECORDED; simulated fixtures visibly SIMULATED.
- T30: reroute preserves completed/current exercises, locked order, prerequisites, prescribed sets/rest, allowed equipment and user preferences. No silent substitution or start. Recommend automatically; Apply Change remains the default commitment action.
- Competitor claims cite primary sources for OnSight, EGYM and Technogym in 11. Do not claim GymFlow is first, unique, or proven superior.
