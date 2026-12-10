# 17 — Approved design system

The user approved these exact two references. They are visual direction, not executable code or a requirement to reproduce sample values. Match the palette, hierarchy, spacing and typography, while adapting layouts to actual data and usable viewport sizes.

## Owner (desktop)
![Approved owner reference](design/owner-approved.webp)

## Member (mobile)
![Approved member reference](design/member-approved.webp)

## Tokens (proposed approximations, not exact sampled colors)
| Token | Value | Usage |
|---|---|---|
| background | #F5F5F5 | canvas |
| surface | #FFFFFF | grouped content |
| text | #232323 | headings/body |
| muted | #737373 | secondary text (verify contrast) |
| border | #E7E7E7 | separators |
| accent | #D4F19B | primary buttons, selected tab, progress |
| accent-ink | #283A12 | readable accent labels |
| available | #246322 | text + small dot |
| occupied | #A52E24 | text + muted red surface if needed |
| unknown | #76511C | text + restrained amber |
| radius | 12–20px | grouped surfaces |
| pill | 999px | toggles and main CTA only |

Use native/system sans (SF on Apple, system fallback elsewhere), no remote font dependency. Base 16px mobile, 14–16px desktop; 22–28px mobile section title, 26–32px desktop page title, use medium/semibold rather than heavy everything. Use tabular numerals for metrics. 4/8px spacing grid; 16–20px mobile margins; 20–24px desktop content padding; 44px minimum mobile interactive targets. Use a single consistent line icon set (existing icons, no emoji branding). Logo: use one simple GymFlow wordmark + modest abstract mark, consistent across both screens. Do not reproduce the different logos in both reference images.

## Anti-slop rules
No dark/neon palette, gradients (including green glows), glass blur, gratuitous bento cards, rainbow/icon background badges everywhere, oversized hero headings, marketing text, sparkles, generic avatars, excessive shadows or gratuitous animations. Prefer white grouped surfaces, quiet borders, open spacing, black pill tabs and soft lime primary controls. Use color only to communicate action/status. Avoid excessive status pills; labels with small dot are sufficient. Use actual data, loading/empty/error states and clear labels. Never fake the screenshot's numbers, charts, member names, camera feeds, time saved or percentage changes. No external decorative stock media. No invented body weight/calories or active member counts.

## Member screens (390px reference; support 375–430 and wider)
- Today: wordmark, Today/Progress segmented tabs, small week strip (real date), workout progress semicircle (completed/total), duration, Start/Resume, simple live equipment list. Four bottom nav items Home/Workout/Plan/Profile; hide unsupported Profile sections or show honest local settings. Use safe-area-inset and scrolling; no fake iOS status bar, no phone frame in app.
- Workout: progress and elapsed/remaining, completed/current/pending rows with sets/reps where defined, inline reroute explanation and Apply Change button. Live recommendation can update automatically; only user-approved reorder is committed if not already confirmed. Current/completed remain fixed. Show stale/unknown and reconnect. Never display `Apply Change` as successful if optimizer rejected change.
- Plan: Gym/Home mode (Home clearly optional if not built), duration presets, curated plan selection, availability, ordered plan preview, Generate & Start. User can lock an exercise; validate constraints. Home mode reuses layout without CCTV and has inventory/space input. Progress view shows measured local completed sessions only; defer optional chart instead of fake values.
- Connection label: small, explicit Live / Stale / Offline and mode label (Live/Recorded/Mixed/Simulated), one consistent placement. Previously created plans remain usable during a connection interruption while the page is loaded; no stale green recommendations. Offline reload/installability is not promised.

## Owner (Mac 13-inch, 1440×900 CSS or 1280×800)
Left rail with Dashboard, Cameras, Equipment, Analytics, Settings; Members only if actual useful anonymized data exists (otherwise omit). Top header gym/branch, session and connectivity. Summary: unique machines, occupied/free/unknown, observed utilization and coverage; reroute count only if implemented from actual events (phone plans local by default). Average wait time and active members are **not** measurable in current P0; replace with observed utilization/coverage or show unavailable with explanation, never use reference sample values.
Main area: live video panels large enough to see person boxes and named zone overlays; responsive grid, no screenshot/stock gym feed in production view. To right, equipment status list with canonical ID, camera count, state and expand details. Lower: measured utilization/coverage, transitions, bottlenecks based on known observation time, zone mapping and actionable coverage alerts. Reroute activity can be shown only if actual anonymized events are added via approved contract; otherwise show a demonstration-only explanation or omit. Camera setup is a functional screen: add source, draw rectangles, assign existing equipment, manual blind spot reports. Provide drilldown, no dead controls.

## UI verification
Compare browser screenshots with attached images at 390×844 and 1440×900; test 375×812, 1280×800. Verify no horizontal overflow, bottom nav does not cover CTA, camera boxes align, all labels have contrast and keyboard focus, no double scroll trap. Screenshot reviews assess design language and hierarchy, not literal pixel matching of fictional content. Use functional props/actions from `18-INTEGRATION-CONTRACT.md`.
