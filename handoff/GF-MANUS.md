# GF-MANUS — independent product audit incorporation

Source: the user's supplied nine-point summary of an audit completed in Manus, received 10 December 2026. Codex did not run Manus or inspect a separate full audit report. Manus receives credit for the supplied audit findings; Codex implemented the following amendments.

| Finding | Incorporated into | Verification / owner |
|---|---|---|
| Camera-powered workout optimization positioning | 01, README, 06 | Product journey prioritizes workout outcomes |
| Stale, obstructed, unreliable, conflicting evidence → UNKNOWN | 01, 05, shared/api.ts | Foundation expiry/conflict tests; Core camera quality tests next |
| Canonical equipment deduplication | shared schemas, 05 | Duplicate public IDs rejected; Core fuses distinct views to one ID |
| Refresh iPhone after reconnect; stale state handling | 12, src/app connection layer | Session/revision/reconnect tests; physical Safari pending |
| Measure existing 2-second server-to-iPhone target | 08 T12/T28, 12 | Local socket timing only so far; physical multi-sample measurement pending |
| Local footage processing; metadata only; owner writes restricted | API allowlist/token/64KB limit, 08 T29 | HTTP tests reject private fields and unauthorized writes; Core lifecycle next |
| Prerecorded fallback visibly labeled | Existing 04/05 plus 08 T29 | Recorded mode preserved in relay tests; video adapter pending Core |
| Preserve constraints, completed work, preferences | 06, 08 T27/T30, shared plan/proposal types | Schema constraints tested; Routing implementation/tests next |
| OnSight, EGYM, Technogym competitor context | 11 | Primary sources checked; no novelty, market or effectiveness claims |

**Decision:** conflicting fresh evidence now yields UNKNOWN. This supersedes the previous occupied-wins wording in 05 and T05. A reliable non-conflicting camera observation is still needed before AVAILABLE. Flagged obstruction is supported; automatic detection of every obstruction is not promised.

**Scope:** no enterprise platform, new external service, paid API, biometric feature or speculative analytics. Physical tests do not block development, but are never marked passed without observation.
