# 09 — Judge demo and pitch

## Physical setup
Mac displays owner/analyzer. Primary iPhone runs real member UI (Safari). Use 3 chairs with stable labels M001 Bench, M002 Leg press, M003 Cable row; M004 represents blind spot. Mac camera covers 2–3 chairs. Spare phone/USB webcam from another angle if available; otherwise use clearly labeled recorded demonstration, not live synchronized evidence. Use only consenting participants; no crowd filming. Keep chairs safe/stationary, no actual heavy exercise. Private Wi-Fi/hotspot verified, model loaded, QR link tested, phone charged. Position Mac so judges see owner display and cameras can see chairs. No credentials or public camera feeds.

## 90-second script
0–15s: “At peak hours, a member's planned equipment may be busy. Looking around tells you what is free now, not how to finish your entire planned workout efficiently. Owners also need to know where bottlenecks happen.”
15–30s: Show Mac live camera overlay and equipment registry, same ID in two views, unique counts. Ask a judge to sit on Bench chair. Show occupancy after debounce.
30–50s: Hand primary iPhone to another judge. Open plan with Bench first, Cable row, Leg press. Start from free baseline or ask seated judge to enter after plan visible. Phone receives occupied state and moves cable row earlier, explains why. Tap Start then Complete; show next exercise. Keep current exercise unchanged if occupancy flips.
50–65s: On Mac show actual session utilization/coverage and blind-spot UNKNOWN, manual report if needed. Demonstrate one-camera loss only if reliable; remaining coverage can continue, otherwise UNKNOWN.
65–80s: If home mode finished, switch phone to Home, remove dumbbells and show a curated pending alternative requiring confirmation. Explain no camera needed. If not implemented, describe as roadmap only.
80–90s: “One shared occupancy layer, two experiences: members get a smarter workout route; owners get operational insight. Existing compatible CCTV is our deployment path. We process video locally and share only equipment metadata.”

## Fallback hierarchy
1. Both live views + live phone. 2. One live + replay clearly labeled, with real phone sync. 3. Two synchronized recorded feeds + actual inference and phone sync. 4. Explicit simulation + real phone sync if model fails. 5. Local Mac member tab if network unavailable, disclose failed phone connectivity; do not claim phone demo. Capture a short screen recording of a successful end-to-end test if possible. Keep exact source labels visible. Never claim measured time savings from demo fixture.

## v3 attribution and flow
During the phone demo, show the reroute proposal appear live and tap Apply Change before starting the next exercise. Explain actual measured session values, not sample screenshot values. Present Codex as the primary builder only if actual implementation supports that claim; acknowledge Antigravity UI/QA and optional Manus research accurately and follow event rules. Show genuine GitHub PRs, Codex sessions and test output if available, never fabricated activity. No need to claim an OpenAI runtime API if none was used.
