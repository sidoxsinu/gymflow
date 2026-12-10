# 13 — Home workout opportunity (P1)

## Validated problem direction
Published home physical activity research describes barriers including time, available space and equipment (see 11). This supports a specific opportunity: a workout plan often becomes infeasible when a user lacks equipment, space or time. It does not establish that our app is effective or novel. Avoid building yet another generic AI coach. Reuse the gym routing engine to handle constraints outside the gym.

## Feature: HomeFlow / Home mode
The member can switch Gym / Home without losing separate session progress. Home mode asks for available equipment (bodyweight, mat, dumbbells, resistance band), space category (small standing area / mat-sized / larger), and minutes. Choose a curated sample plan or user-defined exercises. Mark equipment unavailable mid-session or reduce remaining time. Engine recomputes eligible pending exercises and offers curated alternatives, asks confirmation before changing exercise, preserves completed and active items and rest/locks. No camera required, no room scanning, no form correction, no automated prescription. Display why choices are incompatible and allow user to end early rather than force fit. Data remains local.

| Requirement | Acceptance |
|---|---|
| H01 Mode switch | Separate home and gym session keys; switch without overwriting progress |
| H02 Constraints | Inventory/space/time filter curated exercise requirements; missing equipment not treated as available |
| H03 Adapt | Remove dumbbells and pending dumbbell row becomes blocked; offer a preapproved alternative only if catalog/user allows it |
| H04 Respect plan | Active/completed unchanged; alternatives explicit and accepted; warning if time insufficient |
| H05 Privacy | No cameras, health profiling or cloud dependency; no live gym statuses presented as home equipment |

## Demo
On the same iPhone, choose a 15-minute home plan and declare dumbbells available. Remove dumbbells. Show blocked pending exercise and an approved bodyweight/band alternative if applicable; user taps accept. Explain the shared solver handles live resource availability at gym and self-reported availability at home. If no suitable equivalent, show no substitution; never claim exercise equivalence or medical benefit. Keep this to one polished screen only after P0 is complete.
