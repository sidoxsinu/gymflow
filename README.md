# GymFlow — Product & Engineering Specification

**Version:** 3.0 | **Target:** Codex Community Hackathon, Kochi — Fitness Edition | **Date:** 10 December 2026

> Existing cameras. Less waiting. Smarter workouts.

GymFlow transforms authorized gym camera feeds into estimated equipment occupancy and uses that data to reorder a member's remaining workout. It is not merely a camera viewer. Three experiences share the same domain: Mac/web analyzer, gym owner operations dashboard and real iPhone member app. Home mode is a scoped extension. The hackathon deliverable is a local, functional proof of concept, with a clear path to real CCTV deployment.

## Start here

1. Read `01-PRD.md` for requirements and scope.
2. Read `02-UX-UI.md` for screens and interactions.
3. Read `03-ARCHITECTURE.md`, `04-CAMERA-INTEGRATION.md`, `05-OCCUPANCY-ENGINE.md`, and `06-WORKOUT-OPTIMIZER.md` before coding.
4. Execute `07-BUILD-PLAN.md` in priority order. Test the dual-camera setup FIRST.
5. Use `08-TEST-PLAN.md` as the definition of done and `09-DEMO-PITCH.md` to rehearse.
6. Read `10-PRODUCTION-ROADMAP.md` for real gym deployment; do not implement it during the MVP unless the core is finished.
7. Read `12-DEVICE-SYNC.md` for mandatory iPhone synchronization, `13-HOME-MODE.md` for the optional extension, and `14-API-CONTRACT.md` for shared data contracts.
8. `11-REFERENCES.md` contains technical references and market-validation notes. `AGENTS.md` gives Codex repository-level instructions; `CODEX-STARTER.md` is a ready-to-paste prompt. `fixtures/demo-gym.json` is synthetic configuration data for development and testing.

## Recommended stack

React + TypeScript + Vite + Tailwind CSS; TensorFlow.js COCO-SSD; Canvas/SVG; Vitest; localStorage for non-sensitive configuration. No paid APIs or custom ML training. Use a Mac localhost analyzer and a small Node/Express LAN relay with Server-Sent Events to a real iPhone Safari member app. Use the Mac built-in camera plus a spare webcam/phone or a labeled recorded fallback. Reserve the primary iPhone for the member demo. Actual RTSP/NVR gateway integration is a stretch/future feature, not a claim about the MVP.

## Definition of a successful demo

- A real person is detected in a configured equipment zone.
- Two views of the same machine resolve to one physical machine ID.
- Loss of coverage is represented as UNKNOWN rather than falsely available.
- A real iPhone receives the latest state over LAN; its member can plan, start, complete and see a route change without manual refresh.
- Owner sees measured equipment utilization and coverage.
- A member's workout order changes when an appropriate machine becomes occupied or available, with reasons shown.
- The demo clearly distinguishes live, recorded, manual and simulated inputs.

**Assumptions:** 6–8 focused build hours, one laptop, one iPhone for member demo, optional spare phone/webcam and teammates, no real gym CCTV credentials. These documents specify a build; they do not contain a running app or assert that the cameras have been tested. If both live cameras cannot run concurrently, use one live camera plus a consented prerecorded second view, explicitly labeled.

## v3 — Approved design and agent workflow
Start with `00-START-HERE.md`. Read `15-AGENT-ASSIGNMENTS.md`, `16-GIT-WORKFLOW.md`, `17-DESIGN-SYSTEM.md` and `18-INTEGRATION-CONTRACT.md`. Exact user-selected references are included under `design/`. Individual prompts are in `prompts/`. The v3 design system replaces generic colors and layouts in earlier specs; v3 branch boundaries replace the suggested architecture folder layout where different. Codex is the primary engineering agent; disclose external supporting work truthfully. No actual repository, code, tests or device verification are included in this requirements package.
