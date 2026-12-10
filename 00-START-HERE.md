# GymFlow — Agent execution guide (v3)

**Tonight's objective:** One working Mac analyzer + owner console, one actual iPhone member experience with live rerouting, and a defensible demo. Build the core with Codex, use Antigravity for visual implementation and independent browser QA, and optionally use Manus for a small external audit. The approved UI images are in `design/`. The repository is not yet created and these are specifications, not application code.

## Run in this order
1. Unzip; make this folder the root of a new private GitHub repo named `gymflow` (or choose an existing empty repo). Follow `16-GIT-WORKFLOW.md`. Confirm the event rules allow supporting tools; if not, use Codex for all implementation and skip external agents.
2. Open the root folder in Codex (local IDE/CLI, signed in). Paste `prompts/01-CODEX-FOUNDATION.md`. Merge the foundation after reviewing its tests and actual phone connectivity. This creates the contracts and dev scripts before parallel work.
3. In separate Git worktrees, launch **Codex Core** (`prompts/02-CODEX-CORE.md`) and **Antigravity UI** (`prompts/03-ANTIGRAVITY-UI.md`). They edit different directories. If Codex capacity allows, launch the optional isolated **Codex Routing** task (`prompts/04-CODEX-ROUTING.md`); otherwise Core owns it sequentially. Only one owner at a time for any file path.
4. Optionally give Manus only the sanitized review pack described in `prompts/05-MANUS-AUDIT.md`. Do not grant write access or spend credits on coding. Skip if time or credits are low.
5. Merge feature PRs in order in `16-GIT-WORKFLOW.md`. Paste `prompts/06-CODEX-INTEGRATION.md` into Codex in the integration worktree. Do not claim functionality until tested.
6. Ask Antigravity to run `prompts/07-ANTIGRAVITY-QA.md` on the integrated revision in a separate checkout. It reports findings; Codex implements fixes. Test physical iPhone + camera manually.
7. Use `prompts/08-CODEX-RELEASE.md` for final release checks, demo script and honest contribution summary. Rehearse before optional extras.

**Time gates:** at 45 min phone LAN + webcam; by hour 3 camera state to phone; by hour 4.5 plan/reroute end-to-end; by hour 6 UI integrated; final hour for physical demo and fixes. Cut scope, not the live phone experience. Do not start multiple agents in the same directory. If an agent is unavailable, Codex can take over its branch after explicit handoff.

**Credit strategy:** ChatGPT Plus Codex usage limits and Antigravity trial capabilities vary; check actual account limits. Manus credits are consumption-based, not a fixed per-task fee. Use at most one short Manus task, monitor cost, stop rather than request a second run. No external AI API is necessary at runtime.

Read `01-PRD.md`, `02-UX-UI.md`, `15-AGENT-ASSIGNMENTS.md`, `16-GIT-WORKFLOW.md`, `17-DESIGN-SYSTEM.md`, and `18-INTEGRATION-CONTRACT.md` for decisions. The v3 workflow supersedes earlier generic role suggestions; the original functional specs remain in force unless explicitly amended.
