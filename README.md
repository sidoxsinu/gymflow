# GymFlow — camera-powered workout optimization

GymFlow estimates equipment occupancy from local camera feeds and helps members reorder their remaining workout. The hackathon app combines a Mac owner dashboard, an iPhone Safari member experience and a local Home workout mode. It preserves unknown evidence, workout progress, rest and user locks rather than inventing availability or time savings.

## Run the demo

Install Node 24+ and npm, then run:

```bash
npm run demo
```

The command installs missing dependencies, creates a private `.env` if absent, builds the app, caches the public person-detection model and starts the relay. Internet is needed for the first dependency/model download; subsequent starts use local assets. Existing `.env` settings are preserved. Ctrl-C stops the server.

1. Open the printed **localhost owner URL** on the Mac. Local owner authorization connects automatically; the browser holds the analyzer key in memory only. Manual key entry under Advanced connection is a troubleshooting fallback.
2. Start the Mac camera and grant browser permission. Configure equipment and map zones onto the preview. Equipment, zones and live camera bindings persist locally. Saved cameras can restore when permission is already granted; unsupported permission checks require explicit Start. Recorded files must be selected again after reload.
3. On the same private Wi-Fi, scan **Connect your iPhone** on the owner dashboard. The QR code contains the LAN member/join URL, with no owner key. Create the gym in owner setup first, then enter a short fitness profile on the phone; no account password is needed. Or open the printed `http://MAC_LAN_IP:PORT/workout` in Safari. Never use localhost on the phone.
4. Create a gym plan tailored by curated rules to your goal, experience, selected time and preferred registered stations. Recommendations update automatically; **Apply Change** confirms reordering, while **Start Exercise** and **Complete Exercise** record actual progress. Unknown equipment cannot start a pending gym exercise. An active exercise can still be completed offline. Record actual repetitions with **Log Completed Set**, or elapsed seconds for a treadmill interval; prescribed rest is enforced between logged sets. **Finish Exercise Early** records only what you logged. Completed sessions appear in Today → Progress → Workout History, with actual recorded totals saved on this browser.

Keep one owner tab visible and the Mac awake. Do not expose this unencrypted local relay through a public tunnel. Entry confirmation takes 3 seconds and clear-zone confirmation takes 10 seconds; these evidence holds are separate from the 2-second server-to-phone update target.

Optional **Generate with AI** selects/reorders only the approved exercise preview; doses, equipment and constraints stay curated. It requires deliberate `WORKOUT_AI_ENABLED=1` plus a server-only `OPENAI_API_KEY`, and may incur API charges. It sends goal, experience, time and exercise choices—not display names, membership credentials or footage—to OpenAI. The member must be authorized (or use the local owner address). Without configuration, local Create Plan works normally; API failure/invalid output produces a labeled rule-based plan with no automatic retry. No live paid API success is claimed by the mocked-provider tests.

## Home and fallback modes

In the member Plan screen, choose **Home**, select bodyweight/mat/dumbbells/resistance band, available space and minutes. The curated plan includes compatible exercises. **Update Home Setup** preserves all existing exercise identities, progress, locks and rest; missing equipment blocks pending exercises and eligible pending work can be reordered with explicit Apply Change. Home uses self-reported data and works without the gym connection once the app is loaded. One workout is active at a time; finish it before switching modes. Compatible curated alternatives appear automatically for unavailable Home exercises; **Accept Alternative** explicitly changes a pending unlocked movement while preserving its position, sets and rest. Alternatives are labeled different movements, not equivalent prescriptions. Custom exercises and unapproved substitutions are not implemented.

For camera fallback, import a consented local clip and select **RECORDED** evidence mode. LIVE excludes recorded evidence. **MIXED DEMO** deliberately combines non-contemporaneous sources and is labeled throughout; it does not prove simultaneous live-camera performance. The optional **I consent — record 20-second local fallback** control records only in browser memory, with no audio/upload. Save it outside the repository, such as Downloads or Movies. No private footage is included in Git.

## Verification and current limits

Foundation [PR 1](https://github.com/sidoxsinu/gymflow/pull/1), routing [PR 2](https://github.com/sidoxsinu/gymflow/pull/2), camera Core [PR 3](https://github.com/sidoxsinu/gymflow/pull/3) and Antigravity's approved UI [PR 5](https://github.com/sidoxsinu/gymflow/pull/5) are merged. Codex now maintains the integrated approved UI. Integration and final evidence are tracked in [PR 4](https://github.com/sidoxsinu/gymflow/pull/4) and [GF-05](handoff/GF-05.md).

The integrated checkpoint before the latest membership and tracking additions passed 126 tests across 17 files; final verification is tracked in GF-05. Real Mac camera capture/person detection and physical iPhone **Loaded / Live** plus source-stop → **UNKNOWN** were confirmed. A previous physical timing checkpoint recorded 45 foreground iPhone samples, 44.5–644.4ms, with none exceeding 2 seconds. These measure server emission → browser render acknowledgement → server receipt: a conservative upper bound, not detection latency. Further measurements and live-plus-recorded fallback verification are in progress; GF-05 holds final evidence. Two simultaneous LIVE cameras have not been hardware-verified. COCO-SSD occupancy estimates remain approximate, particularly under obstruction or ambiguous zones; unreliable/conflicting evidence must stay UNKNOWN. RTSP/NVR integration, predictions and production infrastructure remain deferred.

For phone timing, open `/workout?measure=iphone` and keep Safari visible. `npm run demo` enables the bounded, in-memory `/api/demo/latency` report. Client labels are self-reported diagnostics, not authenticated identities or production analytics. Regular `npm start` disables diagnostics unless `DEMO_MEASUREMENTS=1`.

## Development

The implementation uses React/TypeScript/Vite, plain CSS, Express/SSE, TensorFlow.js COCO-SSD and localStorage. No database, paid API or cloud inference is required. External APIs may be used when useful and authorized; the current demo does not need them. Continuous occupancy footage stays local; only necessary occupancy metadata reaches the relay/member. Optional equipment setup assistance is a separate opt-in: with `VISION_ENABLED=1` and your own `OPENAI_API_KEY`, the owner can preview and consent to sending one JPEG still to OpenAI. This may incur API charges; suggestions require owner review and never become live occupancy evidence. Without a key or when scanning fails, manual equipment presets and zone mapping remain functional. Never commit the key or captured still.

Gym membership/profile data is stored in ignored `server/local-data/gym.json`; its bearer credential stays in the member browser. Owner membership controls and profile editing are local demo features, not production identity management. Home-only profiles and all workout history stay in the browser.

`npm run dev` starts Vite on localhost:5173 with an API proxy. The [dev-only UI harness](http://localhost:5173/__preview) is excluded from production. Configure separate `PORT` and `VITE_PORT` values per worktree in ignored `.env`. `npm run env:init` generates the private token in a mode-0600 file; never put it in `VITE_` variables, URLs or commits. `.env.example` lists settings.

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`; CI also runs `npm ci`. Synthetic transport testing is available through `npm run fixture -- occupied --watch`, then `available --watch` after stopping the previous producer and waiting six seconds. The member must show SIMULATED; this does not count as camera or phone verification.

Troubleshooting: use the localhost owner address for automatic authorization; retry local connection if the relay restarted; use explicit Start when camera permission is unavailable; choose a free port for collisions; stop the previous producer and wait six seconds after a 409 write. For phone connection failures, check the active Wi-Fi address, Node firewall access and Wi-Fi client isolation. A Mac member tab is a disclosed fallback, not a physical phone pass.

[Start here](00-START-HERE.md) · [PRD](01-PRD.md) · [Developer guide](DEVELOPER_GUIDE.md) · [Contracts](18-INTEGRATION-CONTRACT.md) · [Test plan](08-TEST-PLAN.md) · [Design references](design/) · [Manus audit](handoff/GF-MANUS.md).
