# 16 — GitHub / Git workflow

One existing PUBLIC repository, `sidoxsinu/gymflow`, with `main` as the integration baseline. The user explicitly authorized autonomous commits, PR reviews, fixes and merges after required checks pass. Separate short-lived branches/worktrees; no direct feature pushes to main, force-pushes, bypassing failing checks or fake authoring. Do not include credentials, private footage, personal data or client code. This supersedes the original private/manual-approval instructions.

## Historical bootstrap (already completed; do not repeat)
Run from the extracted PRD folder. Review contents first. If using an existing repo, stop and inspect it; never overwrite its history. `gh` is optional; create an empty GitHub repo in the browser if not installed. Authenticate using normal GitHub CLI/device flow; never paste credentials into agents.

```bash
git init -b main
git add .
git commit -m "docs: initialize GymFlow product and agent specifications"
gh auth status
# Only if authorized and repo does not already exist:
gh repo create gymflow --public --source=. --remote=origin --push
# Alternatively set origin to YOUR empty repo URL and push main.
git remote -v
git status --short
git switch -c codex/01-foundation
```
If branch protection is available, enable required CI and PRs; otherwise enforce the same checks manually. Do not block a solo team's progress with an impossible required-review rule.

## Branch / merge sequence
| Order | Branch | Owner | Depends on |
|---|---|---|---|
| 1 | `codex/01-foundation` | Codex | docs main |
| 2 | `codex/02-camera-core` | Codex | merged foundation |
| 3 | `codex/03-workout-routing` | Codex | merged foundation; optional parallel |
| 4 | `antigravity/04-approved-ui` | Antigravity | merged foundation; parallel |
| 5 | `codex/05-integration` | Codex | merged feature PRs |
| 6 | `codex/06-release-fixes` | Codex | integrated PR + QA report |

After foundation PR merged, execute from main checkout with clean working tree (replace directory names if they exist). Fetch, fast-forward only; never discard local changes. Keep worktrees siblings, not inside repository.

```bash
git switch main
git pull --ff-only origin main
git worktree add -b codex/02-camera-core ../gymflow-core origin/main
git worktree add -b codex/03-workout-routing ../gymflow-routing origin/main
git worktree add -b antigravity/04-approved-ui ../gymflow-ui origin/main
git worktree list
```
If not enough agent capacity, run the routing branch after camera core, not concurrently. Launch Codex in `../gymflow-core`, second Codex in `../gymflow-routing`, Antigravity in `../gymflow-ui`. Every agent verifies `pwd`, `git branch --show-current`, `git status --short`, `git log -1` before editing. Foundation must predefine scripts/contracts. Worktrees share Git history but not files or node_modules. Run `npm ci` in each; use distinct Vite ports (e.g. 5173/5174/5175); only integration uses real LAN port 8787 unless agreed. Do not run concurrent camera access or relays on the same port. Never have an agent stop another agent's process.

## PR routine (each worktree)
```bash
git status --short
git diff --stat
npm run typecheck
npm run lint
npm test
npm run build
# Add only reviewed, owned files and handoff, not secrets.
git add <owned-paths>
git diff --cached --check
git diff --cached --stat
git commit -m "feat: implement <specific scope>"
git push -u origin HEAD
gh pr create --base main --fill
```
Replace placeholders; only push/PR if authorized. If checks fail, report honestly, open draft PR if helpful; do not claim green. Use `git fetch origin` and merge current `origin/main` into each feature branch before merging it if necessary; resolve only owned conflicts and rerun checks, request lead for shared contract conflicts. Never rebase/force-push published branch. Merge one by one after reviewing changed files and gates. Prefer normal merge commits or squash as team chooses; preserve truthful descriptions and contributor record. Use GitHub issues GF-01..06 if desired (these are local task labels, not existing issue IDs). Add actual PR links to handoff.

## Integration and release
After feature merges, create `codex/05-integration` from updated main in a fresh worktree. Codex owns app wiring and any necessary reviewed contract changes. QA checkout from exact integrated SHA; Antigravity reports without editing. Codex release fixes branch after integration merge. CI: `npm ci`, typecheck, lint, deterministic tests, build on pull_request; no secrets or AI credentials needed. Physical camera and iPhone test are separate manual gates. Tag only a verified release (`git tag -a v0.1.0-demo -m "Verified hackathon demo"` then push if authorized). Keep last working commit as fallback. Record commands, SHA and limitations. No claims that a GitHub repo exists until creation succeeds.

## Git hygiene
Ignore node_modules, dist, coverage, .env and .env.* except .env.example, macOS metadata, camera captures, video files, runtime logs, browser profiles, private test footage. Approved reference images are allowed. Avoid committing local IP, private token, camera URLs or real member details. Use synthetic data and test IDs. Never upload actual footage to external agents. CI must not request permissions beyond read for testing.
