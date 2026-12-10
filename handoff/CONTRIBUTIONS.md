# Actual contributions

Record completed work and observed checks separately from pending verification. Combined test totals below describe their respective checkpoints, not tests authored exclusively by one agent.

| Task | Actual tool/human | Commit/PR | Verified output | Status |
|---|---|---|---|---|
| Foundation | Codex; Sinan authenticated GitHub | [PR 1](https://github.com/sidoxsinu/gymflow/pull/1) | 28 tests, typecheck/lint/build, real-socket SSE and Mac Chrome fixture/stale check | Merged; CI passed |
| Camera + occupancy | Codex Core; Codex lead review/fixes | [PR 3](https://github.com/sidoxsinu/gymflow/pull/3) | 76 combined tests, typecheck/lint/build, official local model assets; later physical Mac person detection confirmed | Merged; integration refinements ongoing |
| Workout routing | Codex Routing; Codex lead review | [PR 2](https://github.com/sidoxsinu/gymflow/pull/2) | 45 combined tests, typecheck/lint/build; constrained planner and persistence | Merged; CI passed |
| Approved UI | Antigravity; Codex review and integration fixes | [PR 5](https://github.com/sidoxsinu/gymflow/pull/5) | Approved owner/member presentation and functional callback wiring; Codex added action/freshness/manual-source safeguards | Merged; Codex maintains followups after handoff |
| Independent product audit | Manus findings supplied by Sinan; Codex incorporated them | [GF-MANUS](GF-MANUS.md) | Nine findings mapped to specs/tests; competitor primary sources checked | Incorporated |
| Home workout mode | Codex Routing; Codex lead integration/review; Antigravity takeover polish | [PR 4](https://github.com/sidoxsinu/gymflow/pull/4) | Curated inventory/space filtering, offline local actions, explicit setup changes, progress/rest/lock preservation, Home UI isolation and tests | Implemented & browser-verified; one active workout limitation disclosed |
| Integration + demo automation | Codex lead, with feature-agent fixes; Antigravity takeover QA/polish | [PR 4](https://github.com/sidoxsinu/gymflow/pull/4) | Controller composition, one-command startup, loopback owner authorization, QR member pairing, gym/profile/AI integration, Supabase Postgres sync (`gymflow-demo`), `wger`+curated exercise catalog, UI overlap/UX fixes; latest combined suite 149 tests / 23 files | Merged & live-verified |
| Physical QA | Sinan operated the physical iPhone/camera checks; Codex inspected app and timing evidence | [GF-05](GF-05.md) | Mac camera/person detection; physical iPhone Loaded / Live and source-stop UNKNOWN confirmed. Previous 45 foreground render-ack samples: 44.5–644.4ms, none >2s | Live OpenAI (`/api/advice`, `/api/workout-ai`, `/api/local/vision`) and browser E2E passed; physical multi-device recheck ready for final demo |

Physical render-ack timing is a conservative server emission → browser render acknowledgement → server receipt upper bound. It is separate from detection confirmation holds. The integration lead owns final evidence and release claims in GF-05. No credentials or private footage belong in this public repository.
