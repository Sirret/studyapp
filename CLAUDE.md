# CLAUDE.md — Snowpack: Study & Cram

**App name:** "Snowpack: Study & Cram" (full/store name) · "Snowpack" (short name: PWA short_name, home-screen label, header) · brand "Snowpack Study". Companion: **Yuki**, the snow wolf. Never hard-code the name — use `APP_NAME` / `APP_SHORT_NAME` from `config/defaults.ts`.

An offline-first study app (SvelteKit PWA) for CS/IS students. Web in a laptop or phone browser is the priority; Android install is future work.

**Resuming unfinished work:** if `docs/WIP.md` exists, a task was interrupted (usage limit, closed chat). Run `npm run wip` first and continue from its checkpoint before anything else (rule 21). Every phase is meant to be doable in a fresh chat: `WIP.md` carries a task across chats mid-way, and `HANDOFF.md` carries the project from one phase to the next.

**Starting a session:** read the last entry of `docs/PROGRESS.md`, plus only the doc sections the current task names (`docs/HANDOFF.md` and the Decisions log at the bottom of `BUILD_PLAN.md` list them; the Decisions log overrides older text). Do not read every doc in full each session; open others only when a question needs them. The code and tests show what already exists.

The docs, for reference:

- `docs/PROMPTS.md` — the import format (Import v2) and the chatbot prompt. Newer than CONCEPT/BUILD_PLAN. Where they disagree, PROMPTS.md (import format, chatbot prompt) and SESSION_NOTES.md (decisions) win.
- `docs/SESSION_NOTES.md` — decisions, fixes and open questions since the original plan (sections A–M). Newer than CONCEPT/BUILD_PLAN. Where they disagree, PROMPTS.md (import format, chatbot prompt) and SESSION_NOTES.md (decisions) win.
- `docs/GAMES.md` — Phase 11, Play (study games).
- `docs/CONCEPT.md` — what the app does and why (the source of truth for behaviour, except where PROMPTS.md or SESSION_NOTES.md is newer).
- `docs/BUILD_PLAN.md` — how to build it: stack, data model, engine specs, phases, defaults.
- `docs/DATA_MODEL.md` — every stored field, the ER diagram and the export format. The source of truth for data.
- `docs/DESIGN.md` — the look and feel: tokens, components, screens, and Yuki the wolf companion (reference art in `docs/design/`).
- `docs/PROGRESS.md` — what has been built so far and the latest test results. Read the last entry first.
- `docs/UNVERIFIED_TESTS.md` — tests that failed only by timeout or under load and passed on a rerun. Log them there (its rule) instead of chasing them mid-phase; the list is reviewed together after Phase 10.

## Toolchain traps (already solved; don't rediscover them)

- **SvelteKit 3:** import with `#lib/path/file.ts`, extension required; `$lib` is gone. Use `$app/env` (not `$app/environment`) and `@sveltejs/kit/hooks` for hook types. Config lives in `vite.config.ts` inside `withPwa`; there is no `svelte.config.js`.
- **Installing packages:** npm 11.2 crashes on resolving, so use `npx -y npm@latest install ...`. Installs remove Kit's generated `node_modules/$app`; `npm run check` restores it.
- **TypeScript stays on 6.0.x.** Scripts run through Node's type stripping, so they import with `.ts` and can't use parameter properties or enums.
- **ESLint import bans must use `regex`:** a `#lib` glob pattern is read as a comment and silently does nothing. `tests/unit/lint/boundaries.test.ts` guards this.
- **Preview:** `npm run preview` serves `build/`; Kit's own preview breaks the service worker.
- **Dexie transactions:** awaiting an async helper inside `db.transaction` can silently drop the transaction ("Transaction committed too early", or writes that don't roll back). For writes across tables, use `ContentStore.writeBatch`.
- **Boundary lint matches file names too:** an engine module named after a banned folder (`exercises.ts`, `ui.ts`, `log.ts`…) trips the engine import rule. Name it differently (e.g. `exercise-kinds.ts`).
- **ts-fsrs 6 declares Node ≥ 24:** under the local Node 23, npm quietly installs 5.x. Pin `ts-fsrs@^6`; only `engine/fsrs.ts` imports it (the legacy sync `fsrs()` facade).
- **Pre-commit runs `vitest --changed`**, which includes untracked test files. While `spec-test-writer`'s tests are still failing (workflow step 2), commit the implementation together with them rather than committing other files first.
- **Big commits on Windows:** with ~70 staged files the pre-commit `eslint --fix` fails with "The command line is too long". Commit in groups of about 40 files (e.g. engine + its tests, then UI, then docs); never skip the hook.
- **No AI credit in commits or PRs:** never add `Co-Authored-By: Claude`, an Anthropic address or a "Generated with Claude Code" line. `.claude/settings.json` turns attribution off and the `commit-msg` hook (`scripts/commit-msg.ts`) refuses such a message; GitHub would list Claude as a contributor.
- **Commit messages are short:** a subject of at most 72 characters (`type(scope): what changed`, e.g. `feat(home): two-column Home and first-run walkthrough`), then, only when something needs explaining, a blank line and at most 2–3 short body lines. Details belong in the docs (WIP, PROGRESS, Decisions log), not the message. The `commit-msg` hook refuses a longer subject.
- **Output:** pipe long commands through `tail` or `grep`, and read `test-results/summary.md`. Tests are scripts, so running them costs little; reading their full output doesn't.

## Rules

1. **Work phase by phase** (`BUILD_PLAN.md` §10). Finish a phase — code _and_ its tests — before starting the next. Never leave stubs, TODO placeholders or mocked engine logic in place of the real thing. The only allowed stub is the interface step of the workflow below (`throw new Error('not implemented')`), and it must be gone before the phase ends — `verify` fails if any remain.
2. **The engine is pure.** Code in `src/lib/engine/` has no DOM, no IndexedDB, no network, no `Date.now()` and no `Math.random()`. Time is passed in; randomness comes from `engine/rng.ts` seeded by `(cardId, sessionId, attempt)`.
3. **Every engine change has unit tests.** Run the tests the change can reach before calling anything done (rule 13). Simulation tests live in `tests/sim`.
4. **No magic numbers.** Every tunable value lives in `src/lib/config/defaults.ts`.
5. **Events are append-only.** Never update or delete a review event. Card scheduling fields (`fsrs`, `due`, `status`, `fragile`, `weak`, `daysCorrect`, `pathStep`, `accuracy`) are caches rebuilt by `replay()`; never write them from anywhere else.
6. **Content writes go through the repository classes in `db/repos/`**, which sets `updatedAt`, `deviceId` and tombstones (`deleted: true`) instead of hard deletes (except archive/replace import, which are explicit).
7. **IDs are `crypto.randomUUID()`.** Keep card IDs stable when regenerating cards from an edited note, so history survives.
8. **No AI at runtime.** Don't add AI SDKs or network calls to scoring, scheduling or planning. The only optional "AI" is the user's own chatbot, outside the app.
9. **Keep the shell small.** A heavy library is only imported from lazy-loaded code, and heavy work (image encoding) runs in a Web Worker. Phase 6 uses none: diagram layout is `engine/diagram-layout.ts`; tesseract.js (OCR) and pdf.js were tried and dropped (`docs/spikes/`), elkjs and Svelte Flow were not adopted; `bundle-check` still rejects all four in the shell. Check the shell stays under `SHELL_JS_BUDGET_KB`.
10. **Mobile first.** Every interaction works by touch at 360 px wide; every drag has a tap alternative.
11. **Never lock the user out** (sleep is a reminder, not a block), and **never add an "I know this" skip**.
12. **Verify library APIs** listed in `BUILD_PLAN.md` §14 against the installed versions instead of assuming.
13. **Test what a change can reach, not everything because you can.** While working, run only the affected tests: `npx vitest run <files>` or `npx vitest run --changed` (it follows imports, so a shared file like `defaults.ts` rightly pulls in many tests; don't narrow that by hand). The full `npm run test` runs once at a checkpoint before its commit, and in the pre-push hook. Before saying a phase is done, run `npm run verify` and make it pass. **Test tiers (e2e):** Every commit: the pre-commit hook (check + vitest --changed) is enough. Component checkpoints: unit tests + `layout.spec.ts` + visual snapshots for the components that changed. Screen-group checkpoints: also the e2e specs for the screens just changed. Full e2e (`npm run verify`) only at the end of a phase or before a push. Always build (`npm run build:test`) before any e2e run so it never tests a stale build. Keep the screenshot check; it's cheap.
14. **Read the logs, don't guess.** When anything fails, read `test-results/summary.md` first, then the specific report it points to (sim scenario `.md`, Playwright trace, coverage). Fix the cause. Exception: a timeout-type failure that passes on a rerun goes into `docs/UNVERIFIED_TESTS.md` (what was checked, e.g. "also fails on the previous commit") and is reviewed after Phase 10; a wrong value or missing element is a bug to fix now.
15. **Never weaken tests to pass.** Don't skip, delete, loosen or `.only` tests, lower coverage thresholds, or bypass git hooks (`--no-verify`). If the spec itself was wrong, fix the spec and record it in the Decisions log.
16. **Log progress.** At the end of each phase, append an entry to `docs/PROGRESS.md` using its template, with numbers from `summary.md`.
17. **Engine functions return traces** (`{ result, trace }`) explaining their decisions; the app logger stores them. Don't put `console.log` in the engine.
18. **Follow the architecture and conventions** in `BUILD_PLAN.md` §15: UI → services → engine/repos, never the other way; stored data as plain zod-typed records (no classes); classes only for repositories and stateful services; discriminated unions with exhaustive `switch`; no `any`; files ≤ 300 lines, functions ≤ 50; JSDoc with `@see` to the spec section.
19. **Data changes are one commit:** touching a stored field means updating `DATA_MODEL.md`, the zod schema and (if indexes change) a Dexie migration together.
20. **Design comes from tokens.** Components use only `src/lib/design/tokens.css` variables and the scales in `DESIGN.md` — no raw hex colours or one-off sizes. Every new component and state goes into the `/dev/ui` style guide. Build Yuki from `docs/design/yuki-cozy.svg`, keeping its named groups; motion only via `transform`/`opacity`; respect reduced motion; never use Yuki to guilt or block.
21. **Always keep `docs/WIP.md` current, so any task can continue in a new chat.** Create it at the start of every phase or multi-step task. Update it after **every** step, not only at the start: each commit, agent launch, agent report, resolved SPEC-GAP and decision, and before any long-running step. It holds the task and where its spec lives, a checklist of steps with what's done (commit hashes) and what's next, which files each agent owns, the full agent briefs (so a new chat can relaunch them), and anything decided but not yet written into the docs. Write it for a reader with no memory of this chat. Delete it in the commit that finishes the task, after HANDOFF.md has absorbed what the next phase needs.

## Workflow for every phase (use the agents in `.claude/agents/`)

1. **Interface first.** Create or update `docs/WIP.md` (rule 21). Write the module's types and exported function/class signatures (bodies: `throw new Error('not implemented')`) and the zod schemas it needs. Commit.
2. **Tests from the spec.** For risky logic (scheduling, merge/replay, planning, grading), call the `spec-test-writer` agent (runs on Sonnet) with the module path and the exact spec sections to read; it reads only those. Read its report; resolve every `SPEC-GAP` (decide, record in the Decisions log, and have the test updated by the agent if needed). Plumbing (repos, schemas, simple services) gets tests written directly, with no agent.
   - Choose the agent by module: `spec-test-writer-haiku` for plumbing (transfer, repos, migrations, import data-mapping helpers); `spec-test-writer` (Sonnet) for the import parser, scheduling, replay/merge, grading, planning and simulation.
3. **Implement** until those tests pass. Do not edit the agent's tests to make them pass; if a test contradicts the spec, fix the spec reading and re-run the agent on that test.
4. **Verify.** `npm run verify` must pass.
5. **Review.** Run the reviewer agent as its own task, in a fresh session (so it doesn't inherit the implementer's context), once per phase: every numbered phase 0–11, plus the Fix pass, Import v2, 8.5 and 8.6. Brief it with: phase name, base commit, the spec sections the phase implements, and the path to test-results/summary.md. It reads the diff (not whole files). Fix its blocker findings; fix or log should-fix and nit. Rerun only if it found blockers.
6. **Hand off and log.** Update `docs/HANDOFF.md` as its last section describes, so the next phase can start in a new chat with only CLAUDE.md, HANDOFF.md and the Decisions log: current state, the APIs and patterns to reuse (and what to stop doing), anything partial or not wired, and the next phase's reading list. Move anything still useful from `WIP.md` into HANDOFF.md or the Decisions log, then delete `WIP.md`. Append the phase entry to `docs/PROGRESS.md`, with any reviewer verdict and any findings deliberately left as `nit`.

Agents are helpers giving a different point of view, not supervisors: give them the specifics they need so they don't read everything. Steps 1–3 repeat per module inside a phase; steps 4–6 run once at the end of the phase. UI-only work (screens, styling) skips step 2 but still gets e2e tests.

**Checkpoints.** Stop at the end of each of these, in every phase (including Fix pass, Import v2, 8.5, 8.6): (a) interface committed, (b) spec tests written, (c) one module implemented and its tests green, (d) verify passing, (e) review done, (f) PROGRESS logged. Also stop if a single step has touched more than ~15 files or the session has run long. At each checkpoint:
1. Commit the work (never leave a checkpoint with uncommitted changes).
2. Update the "Checkpoint log" at the top of `docs/WIP.md` with one row: date · phase · step · model · what was done (one line) · files touched (count) · what's next (one line) · commit hash.
3. Print exactly:
   `CHECKPOINT — <phase> / <step> done (<commit>). Next: <next step>.`
   `Type /clear, then: Continue from docs/WIP.md`
4. Stop. Do not start the next step in the same session.

On "Continue from docs/WIP.md": read only the Checkpoint log's last row, the WIP checklist item it points to, and the files that item names. Do not re-read docs that the last row didn't name.

## Commands (set up in Phase 0)

- `npm run dev` — dev server
- `npm run test` — Vitest (unit + sim), writes reports to `test-results/`
- `npm run test:watch` — re-run affected tests on save
- `npm run test:e2e` — Playwright (mobile viewport)
- `npm run build && npm run preview` — production build, test the PWA offline
- `npm run check` — svelte-check + TypeScript
- `npm run test:report` — builds `test-results/summary.md`
- `npm run verify` — everything CI runs, locally; required before a phase is done
- `npm run wip` — where interrupted work stands: the `docs/WIP.md` checkpoint, changed files, stubs left, type errors per file

## When unsure

`PROMPTS.md` and `SESSION_NOTES.md` override both `CONCEPT.md` and `BUILD_PLAN.md`. Otherwise, if the concept and the plan disagree, follow `CONCEPT.md` and update `BUILD_PLAN.md`. If neither covers a case, choose the option that keeps the engine deterministic and testable, and note the decision at the bottom of `BUILD_PLAN.md` under a "Decisions log" heading.
