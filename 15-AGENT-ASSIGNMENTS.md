# 15 — Agent ownership and handoff

## Principles
Codex genuinely builds the architecture, camera processing, fusion, state relay, workout engine, wiring, tests and release. Antigravity contributes isolated presentation code and browser QA. Manus is optional read-only evidence review. This is a Codex-led project, not an attempt to conceal other tools. Report actual contributions in the demo and comply with event requirements. Do not change commit authors, fake history or manufacture usage evidence.

| Agent | Role | Scope | Why | Deliverable |
|---|---|---|---|---|
| Codex Foundation | Tech lead | scaffold, shared domain/contracts, LAN relay skeleton, UI props, fixtures, CI | repo-wide implementation, terminal/test workflows | foundation PR, pinned lockfile, working test snapshot |
| Codex Core | Computer vision and data | local camera/file adapters, model, zone mapping, fusion, relay publication, owner controller | complex typed state and correctness | core PR, tests, local live demo |
| Codex Routing | Member logic (optional parallel Codex session) | pure workout planner, constraints, home P1 only after core, member controller | deterministic algorithm, edge cases | routing PR, tests |
| Antigravity | UI implementation | approved owner/mobile visuals and responsive layout, components only | browser inspection and visual iteration | UI PR, screenshot report |
| Manus | Independent reviewer | narrow research and risk review, no code/repo credentials | web research/synthesis | one concise audit, sources, priorities |
| Codex Integration | Lead integrator | real props wiring, phone sync, build, regression/security fixes | cross-module debugging and review | integration PR, physical checklist |
| Antigravity QA | Browser tester | integrated visual/interaction checks, report only | live browser/DevTools | screenshots, repro steps, P0 issues |
| Human | Release owner | rules, permissions, physical iPhone/camera tests, merges, final pitch | actual hardware and accountability | demo pass/fail and truthful attribution |

## File boundaries after foundation
Foundation alone creates package.json, lockfile, config, entrypoints, shared contracts, UI props, placeholder routes and CI. Feature agents must not edit those files. Core: `src/features/{cameras,detection,equipment,occupancy,owner}/`, `server/` and core tests, not UI components. Routing: `src/features/{workout,home}/`, member controller and routing tests. Antigravity: `src/ui/` including CSS and component-local visual tests only. Shared imports are read-only for feature agents. Integration owns `src/app/`, changes to shared contracts and any approved cross-cutting fixes. Test locations: colocated in owned directories. Never edit another agent's files to unblock yourself; record a contract-change request in your handoff and notify the lead. No new dependencies without lead approval.

## Completion handoff (every agent)
Write `handoff/<task-id>.md` with branch, base SHA, scope, files changed, acceptance criteria, commands actually run and exit statuses, tests not run, screenshots if relevant, blockers, limitations, next step. Distinguish sample/recorded/simulated from live results. Include PR URL if pushed. Human/Codex lead reviews diff. Record each actual tool's work in `handoff/CONTRIBUTIONS.md` (not fabricated percentages).

## Capability references
- OpenAI Codex repo instructions/review: https://learn.chatgpt.com/docs/agent-configuration/agents-md and https://developers.openai.com/blog/custom-code-review-rules-for-codex
- Google Antigravity browser and QA: https://antigravity.google/docs/browser/ and https://codelabs.developers.google.com/agentic-ui-automation-with-antigravity
- Manus usage: https://manus.im/help/credits . Exact task cost cannot be guaranteed; no assumption that 300 credits covers a full build.

Assignments are recommendations based on documented capabilities, not a benchmark claiming one agent is universally superior.
