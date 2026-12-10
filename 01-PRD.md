# 01 — Product Requirements Document

## 1. Product overview

**Name:** GymFlow
**Tagline:** Less waiting. More training.
**One-liner:** A camera-powered workout optimization platform: local camera evidence informs a live iPhone workout plan that adapts around equipment availability while preserving exercise constraints and user choices. An owner dashboard reveals measured equipment bottlenecks. Occupancy is the input, not the whole product.

### Problem

During peak hours, members may encounter occupied machines, rearrange workouts manually, or abandon planned exercises. Looking around works well in a small, visible gym; it is less useful across separate rooms/floors, before arrival, and when a member must manage several exercises and a time budget. Owners may lack objective equipment utilization data. Existing CCTV, where authorized and technically accessible, offers a possible input without per-machine sensors. Camera presence is an imperfect proxy for equipment use.

### Hypothesis

A reliable, uncertainty-aware occupancy layer coupled to exercise constraints and a dynamic scheduler can reduce avoidable waiting relative to following a fixed exercise order. Validate this with representative gym footage, member interviews and an actual pilot before claiming market-wide effectiveness or savings.

## 2. Personas and jobs

| Persona | Job to be done |
|---|---|
| Member with 30–60 minutes | Complete planned exercises with fewer avoidable waits; understand what to do next. |
| Gym owner/manager | Configure cameras and equipment once; see availability and bottlenecks without manual counting. |
| Home exerciser | Adapt a chosen workout to equipment, space and time constraints without gym access. |
| Trainer | Preserve prescribed order, equipment suitability and rest requirements while adapting a plan. |

## 3. Goals and non-goals

**Goals:** live visual occupancy, shared equipment identity across cameras, honest handling of blind spots, transparent workout optimization, simple owner setup, privacy-first prototype, a memorable physical demonstration.

**Non-goals for MVP:** exercise form correction, medical advice, automatic gym layout reconstruction, facial recognition, tracking identities across cameras, individual member surveillance, real-time reservation enforcement, production authentication, cloud multi-tenancy, guaranteed wait prediction, native App Store distribution, billing, full production CCTV compatibility, automated exercise prescription.

## 4. Prioritized requirements

P0 = must work tonight; P1 = only after P0 passes; P2 = future.

| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| FR-01 | P0 | Camera source management | Enumerate permitted local cameras, select distinct sources, preview, start/stop; show actionable permission/device errors. |
| FR-02 | P0 | Recorded fallback | Import a local video as a second camera; label it RECORDED; process with same detector; never claim live. |
| FR-03 | P0 | Equipment registry | Add/edit/remove machine with immutable unique ID, name, type and optional location. Seed 3–4 demo machines. |
| FR-04 | P0 | Zone editor | Draw or resize a rectangle per camera and link to existing machine ID; show overlays in correctly mapped video coordinates. |
| FR-05 | P0 | Person detection | Run pretrained person detection; render boxes for visible people; avoid face recognition; score/filter detections. |
| FR-06 | P0 | Multi-camera fusion | Two camera zones mapped to one machine produce one status and one utilization interval. |
| FR-07 | P0 | Stable status | Debounce short passersby, release after continuous reliable empty evidence; handle disconnected/stale cameras and conflicts. |
| FR-08 | P0 | Blind spot | Show UNKNOWN if unobservable; optional time-limited staff/manual occupancy update. Never infer FREE from missing frames. |
| FR-09 | P0 | Owner view | Camera cards, health, machine status, confidence/source explanation, count of unique physical machines, event log. |
| FR-10 | P0 | Member view | Create/select a curated workout, specify time budget, show next exercise and remaining order. |
| FR-11 | P0 | Adaptive routing | Recompute on meaningful state change or completion; preserve locks/prerequisites, rest and in-progress exercise; explain changes. |
| FR-12 | P0 | Persistence | Store equipment/zone/workout configuration locally, versioned; reset demo; never persist credentials or automatically retain camera footage. Explicitly consented fallback clips remain local and outside Git. |
| FR-13 | P0 | Source transparency | Distinct LIVE / RECORDED / MANUAL / SIMULATED labels; mark mixed-source results. |
| FR-14 | P0 | Measured utilization | Aggregate known observed occupied/available time; expose unknown duration and sample coverage; no fake analytics. |
| FR-15 | P1 | Scenario comparison | Deterministic synthetic comparison of fixed order vs dynamic routing, same input workload/occupancy schedule, actual computed metrics. |
| FR-16 | P0 | Real iPhone member screen | Safari opens member URL on the same network; owner occupancy changes reach phone within 2 seconds of server receipt; plan, Start/Complete and reroute all work on the phone. |
| FR-17 | P1 | Demo simulation | Explicitly labeled deterministic simulation and reset for failure fallback. |
| FR-18 | P2 | Real IP CCTV connector | Authorized RTSP/ONVIF gateway on gym LAN, health and credential security. |
| FR-19 | P2 | Predictive availability | Learn from sufficient historical observations; disclose uncertainty, baseline and errors. |
| FR-20 | P2 | Multi-user optimization | Fair queueing/soft recommendations with contention awareness; no guarantee of availability. |
| FR-21 | P0 | Shared state API | Local Node server receives analyzer snapshots, broadcasts sanitized occupancy and tracks connection freshness; no video sent to phone. |
| FR-22 | P0 | Owner insights | Per-machine observed usage, coverage, busiest machine and manual blind-spot update; no fabricated data. |
| FR-23 | P1 | Home mode | Choose inventory, space and minutes; use the same constraint-based router, offer curated substitutions only with confirmation. |
| FR-24 | P0 | Connection recovery | Phone clearly shows stale/disconnected data, disables live recommendations, reconnects and fetches current snapshot without losing workout progress. |
| FR-25 | P0 | Frictionless demo setup | One-command startup, automatic same-origin loopback owner authorization, automatic relay recovery, saved mappings/camera choices/plans, local QR and exact member LAN URL. No registration or repeated key entry. |

## 5. Status model

**Demo operation clarification:** use existing reliable libraries, internet resources, APIs, cloud services or useful AI where they add meaningful capability with less complexity; no unexpected paid usage. Keep the working local camera pipeline and approved UI. Pre-cache current assets for resilience, without making offline operation a blanket product restriction. Never weaken LAN write authorization or remove recording consent. Record actual workflow evidence; passing unit tests alone is insufficient.

Equipment states: AVAILABLE, OCCUPIED (includes possible between-set use), UNKNOWN. Stale, obstructed, unreliable or conflicting camera evidence produces UNKNOWN; conflict remains visible as an explanation. This Manus audit rule supersedes the earlier occupied-wins conflict rule. A short hold preserves OCCUPIED only while evidence remains reliable and non-conflicting; it is not proof that a person is resting. Manual status is explicit, expires and is auditable. No-coverage cannot silently become AVAILABLE. A confirmed staff override can provide a temporary report but is not a camera observation and cannot erase reliable contradictory evidence.

## 6. User journeys

**Owner:** Open setup → add local cameras → register equipment → map usage zones to shared IDs → verify status by sitting/standing → monitor events and coverage → optionally report blind-spot status.

**Member (iPhone Safari):** Scan member QR or open LAN URL → Select workout and time budget → see best eligible next exercise → exercise starts (explicit member click) → mark complete → see next recommendation; when a machine changes status, reroute only pending flexible items; if all blocked, show options and uncertain availability rather than fabricate a solution.

**Home user (P1):** Choose available equipment, space and time → build a compatible plan → start/complete exercises → if equipment becomes unavailable, review a curated substitution. No camera required.

## 7. Metrics and validation

| Metric | Definition |
|---|---|
| Occupancy detection latency | Time from controlled entry/exit to stable equipment state; includes debounce. |
| Machine identity correctness | Unique equipment IDs counted once regardless of overlapping views. |
| Coverage | Known observation duration / total monitored duration. |
| Occupancy agreement | Compare states against manually annotated test intervals; report sample size. |
| Estimated waiting | Simulation-only until real wait times are collected; report assumptions and baseline. |
| Actual member waiting | Pilot: timestamp when member seeks machine vs begins exercise, with consent. |

Targets for demo (not measured): at least 3 machines, 2 camera inputs or one live plus clearly recorded fallback, 3-second entry hold and configurable exit hold, update routing within 1 second after fused state event, no false free when all observations stale, no double-counting. Hardware speed and precision must be tested.

## 8. Constraints and product decisions

- CCTV integrations vary by vendor and recorder; authorized access is required. Browser cannot generally open raw RTSP directly.
- Manual zone calibration is deliberate: affordable, explainable, avoids unreliable automatic equipment detection.
- Camera-based status estimates potential use, not ownership or intent. Passersby, towels, resting and occlusion remain limitations.
- MVP runs on the Mac with a small LAN server, and the member view runs on an actual iPhone. One authorized analyzer and one or more independent local member sessions; no production authentication or cross-user queue guarantees. No production claims.
- Use deterministic algorithms for reliability; do not call LLMs for every frame or scheduling decision. Codex is the development tool, not a required runtime dependency.

## v3 amendments — approved design and execution
The supplied `design/member-approved.webp` and `design/owner-approved.webp` are the approved visual references; follow 17 for layout, tokens and sample-data restrictions. Primary device is a real iPhone Safari member app, not a camera. Owner analysis and owner UI share a Mac web application. Default rerouting updates recommendations live and commits a new pending sequence only on Apply Change; optional user-enabled auto-apply is P1. Never reorder in-progress/completed or locked/prerequisite-incompatible exercises. The dashboard may not infer active member counts or actual wait-time savings from overlapping camera views; show unique equipment counts, observed utilization and coverage instead. If no anonymous member routing telemetry is implemented, omit the owner reroute count. Home mode stays P1. Follow 15–18 for agent roles, Git workflow and shared boundaries. These requirements take precedence over conflicting earlier suggestions.

### MVP-first owner and member journey (user override, 10 December 2026)
One gym per local server: create/edit gym identity, persistent unique joining QR/link, short member fitness profile, owner membership management, equipment CRUD and canonical multi-camera mapping. Generate a useful workout from goals, experience, time and equipment; use a validated curated fallback when optional API credentials are unavailable. Track actual sets/repetitions or timed intervals, completed workout history and Home substitutions. Live occupancy drives automatic suggestions; applying a change preserves active/completed work and constraints. Optional vision assistance uses an explicitly approved still, never continuous footage, and requires owner confirmation/correction before equipment mapping. Useful external services are allowed; no unnecessary migration or unexpected paid usage. Product flow takes priority over extra infrastructure.
