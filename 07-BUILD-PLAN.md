# 07 — Overnight build plan

Assumption: 6–8 focused hours; one Mac, primary iPhone, optional spare camera. Work end-to-end before polish. The actual phone experience is a release gate, not stretch.

| Time | Work | Exit gate |
|---|---|---|
| 0–45 min | LAN server, iPhone Safari connectivity, two camera input feasibility; choose fallback | Phone receives test state from Mac without refresh; Mac webcam works |
| 45–120 min | Registry, local camera/file inputs, pretrained detection, zone mapping | Visible live person boxes and one equipment changes state |
| 120–180 min | Fusion, stale timers, manual reports, relay publish and UI | Shared ID dedup; iPhone gets sanitized fused state |
| 180–270 min | Phone workout builder, rest/locks, routing, start/complete, persistence | Live chair occupancy changes recommendation on physical iPhone |
| 270–330 min | Owner overview, measured utilization, coverage, camera health, logs | Owner metrics derived from events, not hardcoded |
| 330–390 min | Tests, disconnect/reconnect, source labels, UI polish | P0 test matrix pass, demo fallback verified |
| 390–450 min | Home mode only if core passes; otherwise fix P0; record consented replay | Home inventory adapts plan or explicitly defer |
| 450–480 min | Rehearse pitch and reset | Repeat demo twice including phone and offline/recorded fallback |

If time short, keep three equipment, rectangular zones, one live camera plus labeled replay, three-exercise plan, simple QR/link, deterministic ranker, owner utilization bars. Cut RTSP implementation, prediction, automated layout, full auth, payments, charts beyond basic bars, native app, home mode and multi-user coordination before compromising P0. Do not spend more than 45 minutes on camera pairing or complicated CSS. Mac analyzer + live iPhone sync are mandatory.

## Parallel roles (if team)
A: camera + occupancy; B: shared relay + phone planner; C: owner UX + tests/demo. Agree on contracts in 14 before work. Solo: follow sequence. Use Codex to implement/test discrete features; commit after each gate, avoid unreviewed large rewrites. No credentials in git.

## v3 agent execution overlay
Follow 00, 15 and 16. Foundation first, then parallel isolated worktrees: Codex camera core, Codex routing (second session if available), Antigravity UI. Manus audit optional and non-blocking. Merge reviewed PRs, Codex integrates and runs tests, Antigravity performs independent browser QA, Codex fixes, human verifies physical iPhone and camera. Timebox visual polish; if P0 cannot pass, cut home, charts, RTSP and prediction. No shared working directory.
