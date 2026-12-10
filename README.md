# GymFlow — Real-Time Equipment Availability & Adaptive Workout Routing

GymFlow connects live camera-based equipment occupancy detection with adaptive member workout routing. Gym owners monitor station availability over HTTPS without transmitting video frames, while members automatically receive real-time workout reorder suggestions when target machines become occupied.

## Live Deployment

- **Deployed App (HTTPS):** [https://gymflow-fgox.onrender.com](https://gymflow-fgox.onrender.com)
- **Interactive Judge Demo (No Setup):** [https://gymflow-fgox.onrender.com/demo](https://gymflow-fgox.onrender.com/demo)
- **Gym Owner Console:** [https://gymflow-fgox.onrender.com/owner](https://gymflow-fgox.onrender.com/owner)
- **Member App (Join via QR or Profile):** [https://gymflow-fgox.onrender.com/workout](https://gymflow-fgox.onrender.com/workout)
- **Home Workout Mode:** [https://gymflow-fgox.onrender.com/home](https://gymflow-fgox.onrender.com/home)
- **Searchable Exercise Library:** [https://gymflow-fgox.onrender.com/exercises](https://gymflow-fgox.onrender.com/exercises)
- **Remote Camera Node (QR-paired):** [https://gymflow-fgox.onrender.com/camera](https://gymflow-fgox.onrender.com/camera)
- **Public GitHub Repository:** [https://github.com/sidoxsinu/gymflow](https://github.com/sidoxsinu/gymflow)

> **Hosting note:** The live deployment runs on Render's Free tier (`node dist/server/index.js`). After 15 minutes of inactivity, the first request may take ~30–50 seconds to wake.

## Visual Overview

| Owner Console (Desktop) | Member Experience (Mobile) |
|---|---|
| ![GymFlow Owner Console](design/owner-approved.webp) | ![GymFlow Member App](design/member-approved.webp) |

## Key Features

- **Gym Owner Console (`/owner`):**
  - Guided 3-step **Quick Setup** checklist (`Camera + equipment -> Map zones -> Invite members`); the first step keeps one-click camera connection, equipment suggestions/manual presets and station selection together.
  - Create and manage gyms (`POST /api/gyms`, `PUT /api/gym`) with owner email/password accounts and per-gym tenant checks. Registration uses a short memorable password (6+ characters; no symbol rules). Legacy passcodes remain server-side only for local compatibility.
  - Add, edit, categorize, search, filter, and remove equipment (`GET/PUT /api/owner/config`) persisted in Supabase Postgres.
  - Browser-based **COCO-SSD** person detection (`@tensorflow/tfjs` + `@tensorflow-models/coco-ssd`) across built-in webcams, USB cameras, consented local recordings, and **QR-paired smartphone/external camera nodes (`/camera`)** over HTTPS, plus RTSP/ONVIF stream bridge guidance for IP cameras.
  - **OpenAI Vision Equipment Scan (`/api/local/vision`):** Scan the current camera frame with one click (or upload a still) to suggest and categorize gym equipment with owner confirmation; live video is never uploaded.
  - **Public HTTPS Registration QR Codes (`/api/local/member-qr.svg`):** Generates scannable QR codes pointing directly to the deployed `/workout?join=...` URL.
  - Measured utilization analytics, equipment transition logs, and **AI-prioritized operational recommendations** (`/api/advice`).
- **Gym Member App (`/workout`, `/plan`):**
  - Frictionless QR onboarding and persistent fitness profiles (`POST /api/join`, `GET/PUT /api/me`).
  - **Natural-Language AI Workout Generation (`/api/workout-ai`):** Describe a workout request (e.g., *"I have 30 minutes and want to train chest"*) to select and order curated exercises tailored to live equipment availability while keeping prescribed sets, reps, and safety rules intact.
  - Real-time **Server-Sent Events (`/api/events`)** occupancy updates, adaptive **Reroute Suggestions** (`Apply Change`), interactive set/rep & interval logging, rest timers, exercise locks, and persistent workout history (`GET/POST /api/workouts`).
- **Home Workout Mode (`/home`):**
  - Zero-CCTV workout planning filtered by home equipment (bodyweight, mat, dumbbells, resistance bands) and floor space, with compatible substitutions and AI generation.
  - Responsive member workspace keeps the approved mobile layout on phones and expands into a centered desktop layout on larger screens.
- **Exercise Library (`/exercises`) & Interactive Sandbox (`/demo`):**
  - Searchable and muscle-filterable catalog backed by `wger.de` v2 API with curated fallback cues (`GET /api/exercises`).
  - Isolated `/demo` workspace for exploring floor occupancy toggles and member rerouting without modifying live gym data.

## Architecture

- **Frontend:** React 19, TypeScript, Vite 8, installable PWA (`manifest.webmanifest`, `sw.js`, vector icons), plain CSS (`#F5F5F5` / `#FFFFFF` / `#232323` / `#D4F19B` design system) responsive across mobile, tablet, and desktop.
- **Backend & Real-Time:** Node.js 24, Express 5, Zod validation, SSE (`/api/events`), fixed-window per-IP + daily OpenAI budget rate limiting (`server/rate-limit.ts`).
- **Database & Persistence:** Supabase Postgres (`gyms`, `gym_members`, `gym_configs`, `gym_owners`, `workout_sessions`, `equipment_events`, `relay_snapshots`) with Row Level Security (`supabase/migrations/`). Local JSON remains a resilient development fallback.
- **AI & Vision:**
  - Client-side TensorFlow.js COCO-SSD person detection (video stays local in the browser; only machine occupancy metadata is sent).
  - Server-side OpenAI `gpt-4.1-mini` structured JSON outputs for equipment photo recognition, natural-language workout selection, and owner action prioritization.

## Local Startup

Requirements: **Node.js 24+** and **npm**.

```bash
npm run demo
```

This installs dependencies if needed, initializes `.env`, builds client & server bundles, caches the COCO-SSD model assets, and starts the server (`http://localhost:8787/owner` by default, or configured `PORT`).

For the shortest judge walkthrough, open `/owner`, create the gym, choose **Camera + equipment**, then open **Invite members** and scan the generated QR from a phone. See [`handoff/GF-08.md`](handoff/GF-08.md) for the final acceptance record.

### Environment Variables (`.env.example`)

- `PORT` — HTTP server port (defaults to `8787`)
- `ANALYZER_TOKEN` — 32–256 character URL-safe secret for analyzer snapshot writes (run `npm run env:init`)
- `PUBLIC_HOSTED` / `PUBLIC_ORIGIN` — hosted HTTPS mode and public QR origin. `OWNER_PASSCODE` is a legacy server-only fallback and is never shown in the normal owner flow.
- `OPENAI_API_KEY`, `VISION_ENABLED=1`, `WORKOUT_AI_ENABLED=1`, `OPENAI_DAILY_LIMIT` — OpenAI structured vision & workout endpoints
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVER_EMAIL`, `SUPABASE_SERVER_PASSWORD` — server-side Supabase Postgres persistence, including owner accounts

### Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Public Deployment (Render)

The repository includes [`render.yaml`](render.yaml) for one-click Blueprint deployment on Render's Free plan (Node 24, `npm ci && npm run build`, `node dist/server/index.js`, health check `/api/health`) and [`vercel.json`](vercel.json) + [`api/index.ts`](api/index.ts) for serverless deployment compatibility. Ensure `ANALYZER_TOKEN` uses URL-safe characters (`[A-Za-z0-9_-]`, 32–256 chars).

## Contributors & Attribution

- **Muhammed Sinan M (`@sidoxsinu`):** Product direction, repository ownership, physical iPhone/camera verification, and Render/Supabase setup.
- **OpenAI Codex:** Foundation, occupancy engine, workout routing, initial integration lead, and test architecture ([PR #1](https://github.com/sidoxsinu/gymflow/pull/1), [PR #2](https://github.com/sidoxsinu/gymflow/pull/2), [PR #3](https://github.com/sidoxsinu/gymflow/pull/3)).
- **Antigravity:** Approved UI implementation ([PR #5](https://github.com/sidoxsinu/gymflow/pull/5)), MVP completion, Supabase Postgres & RLS integration, OpenAI & `wger` integrations, SaaS UX refinement, installable PWA & `/camera` remote camera node, and public Render deployment ([PR #4](https://github.com/sidoxsinu/gymflow/pull/4), [PR #6](https://github.com/sidoxsinu/gymflow/pull/6), [PR #7](https://github.com/sidoxsinu/gymflow/pull/7), [PR #8](https://github.com/sidoxsinu/gymflow/pull/8), [PR #9](https://github.com/sidoxsinu/gymflow/pull/9), [PR #10](https://github.com/sidoxsinu/gymflow/pull/10), [PR #11](https://github.com/sidoxsinu/gymflow/pull/11)).
- **Manus:** Independent product audit ([`handoff/GF-MANUS.md`](handoff/GF-MANUS.md)).

## Current Limitations

- Render Free tier sleeps after 15 minutes of inactivity (~30–50s cold wake on first visit).
- New hosted owner workspaces start empty; use `/demo` only for an explicitly labeled simulated sample.
- COCO-SSD person detection accuracy depends on camera angle, lighting, and non-overlapping zone rectangles; obstructed or unmonitored equipment remains `Unknown` rather than assuming availability.
- Physical iPhone camera/Safari multi-device pairing on the Render HTTPS URL was verified via live API/SSE/QR checks; live multi-device iPhone camera + Safari walkthrough should be tested directly on physical hardware during the demo.
