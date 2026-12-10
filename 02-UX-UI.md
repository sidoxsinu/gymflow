# 02 — UX / UI Specification

## Product design

A clean sports-technology control center with a high-contrast neutral base, simple typography and prominent equipment states. Use green for AVAILABLE, red for OCCUPIED, amber for UNKNOWN, muted neutral for offline; always include text/icons, never rely on color alone. Responsive from 375 px member view to desktop owner dashboard. Large live status changes readable from several metres during judging.

## Views

### A. Setup wizard (/setup)

1. Add camera: local device selector; file import; source type and name. Request video only. Show preview and error/retry. Show source labels. Disable same device selected twice by default.
2. Register machines: stable ID, display name, category, room/floor, optional group. Reuse existing ID for overlapping feeds.
3. Map equipment: choose camera, drag rectangle over actual usage area, select existing machine, save; overlay machine ID, current observation and editable boundary. Avoid corridors; preview before save. Warn about adjacent zones overlapping.
4. Review coverage: show each machine and linked views. No mapped views = UNKNOWN. Test by entering/leaving zones. Save non-sensitive config.

### B. Owner dashboard (/owner)

- Top: GymFlow logo, mode banner, session time, source health, setup/reset actions.
- Summary: unique machines, available, occupied, unknown. Each machine contributes once; counts sum to total.
- Camera grid: 1–2 live or recorded panels with person boxes, zone overlays, observed state, last observation, FPS/health. No raw video recording.
- Equipment cards: name, ID, fused status, mapped cameras, source and uncertainty/conflict. Expand for per-camera evidence and last update. Manual report only if needed; show expiration.
- Event log: machine state transition, timestamp, reason. Optional observed utilization chart with coverage and source labels.
- Optional visual floor map: simple SVG layout from configured position; not a real geometric mapping of CCTV views.

### C. iPhone member view (/workout) — P0

- Phone-first bottom navigation: Today / Equipment / Plan / Home (home P1). Landing shows connection badge and gym name; no camera permission or raw video. Pair via QR or typed local URL.
- Choose example plan (full body / upper body) and time budget; user-defined exercise order/locks; no medical guidance.
- Prominent next eligible exercise, machine, availability and reason; Start / Complete actions.
- Remaining plan: sequence, required machine alternatives, estimated duration, dependencies/locks, current/complete state.
- When occupancy changes: small explanation e.g. "Bench press appears occupied; cable row moved ahead." Do not interrupt an exercise already in progress. Show UNKNOWN explicitly and ask member to verify if they choose it.
- All blocked: show "No confirmed available eligible exercise"; wait, verify manually or choose an approved alternative. No invented ETA.
- If available time cannot fit remaining planned sets, show honest time-budget warning; never automatically cut prescribed sets/rest.

### D. Owner insights (/owner/insights) — P0

Show observed utilization per machine as occupied known seconds / total known seconds, plus coverage separately; show busiest observed machine only when samples exist. Show a session event timeline, source health and no-coverage count. Use a clear empty state before enough observations. Owner can add manual reports, edit mappings and see a floor map. No person-level analytics.

### E. Home mode (/home, P1)

Choose inventory (bodyweight, mat, dumbbells, resistance band), space and time; select a curated plan and see eligible exercises. Change inventory/time mid-plan, review substitutions, and preserve completed/current exercises. Home data stays on the member device; no CCTV occupancy in home mode.

### F. Demo comparison (/demo, P1)

Side-by-side fixed plan and optimized plan timeline using identical synthetic scenario and assumptions. Show elapsed, waiting, completed exercises and unavailable/unknown coverage. Banner: SIMULATED scenario, not real gym savings. Provide reset.

## Interaction rules

- Camera permission denial and model load failures: actionable retry + recorded fallback, status becomes UNKNOWN.
- No silent substitution of recorded/simulated sources. Use explicit badges and persistent mode banner; show MIXED when relevant sources differ.
- Confirm destructive reset; stop all media tracks on deletion/unmount and revoke object URLs.
- Provide loading state for model, camera, inference; don't mark equipment free during startup.
- Keep last known state separately from current state, with freshness; never display stale green as current free.
- Keyboard-accessible controls, large tap targets, labels, readable contrast. Zone editor can expose numeric normalized rectangle inputs as fallback.

## Suggested screen layout

Desktop: left navigation (Overview / Cameras & Zones / Insights / Demo), primary camera grid and machine list to right; responsive stacked cards on mobile. Use a consistent header and sparing motion to highlight status transitions. Build core flows before decorative animations or charts.

## Approved visual direction (v3 overrides earlier generic styling)
See `17-DESIGN-SYSTEM.md` and the exact attached `design/owner-approved.webp` and `design/member-approved.webp`. Soft lime, off-white, black text, neutral dividers; no neon/dark gradients or unnecessary badges. Member bottom navigation and owner sidebar follow 17. Default reroute flow is real-time proposal + Apply Change. Keep visual fixtures labeled and dev-only. Replace fictional reference metrics with measurable values or omit them.
