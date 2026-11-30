# WIP — UX/UI fix pass (spec: `docs/UX_FIX_PASS.md`)

Spec: `docs/UX_FIX_PASS.md` (user-approved, values are the spec; where a value fails contrast or doesn't fit, stop and ask). Part A gets merged into `DESIGN.md` in step 0; after that DESIGN.md is the single source for the look. Base commit **6998631** (pushed). **Push only after the user confirms.** Reviewer runs at the end (CLAUDE.md step 5).

## Checkpoint log

| Date | Phase | Step | Model | What was done | Files | Next | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-11-24 | UX pass | plan | Opus 5.5 | plan approved (Q1–Q14 all as recommended + additions); WIP + Decisions rows | 3 | step 0 DESIGN merge + breakpoint tokens | 1dbe42a |
| 2026-11-25 | UX pass | 0 DESIGN merge + breakpoints | Opus 5.5 | Part A merged into DESIGN (§4.1, §5, §6, §7, §9, §10, §13); custom-media breakpoint tokens + guard test; no pixel moved; unit 2624 | 19 | step E: key-terms scope bug (reproduce first), then step 1 | dfc741f |
| 2026-11-27 | UX pass | E key-terms scope + door counts | Opus 5.5 | cause: `@topic` with plain lines read as map entry → `map-entries.ts`; `matchTopic` key first; `readerTerms` guard; course page awaits card paths; unit 2641/2641, learn.spec 3/3 | 14 | step 1 tokens + components (1a first) | 1348f46 |

## What already exists (reuse; don't rebuild)
- **Tokens:** `design/tokens/base.css` (sizes 12–44, `--space-2…32`, radii, `--size-px-*`), `semantic.css` (type roles: `--type-label` 12, body 17/150, reading 17/155; `--content-max` 560, `--page-max` 1280, `--sidebar-width` 260, `--screen-gutter` 16, `--card-gap` 12; only shadow `--shadow-raised` flat 2px 3px). `tokens.ts` mirrors colours (`THEME_COLORS`, `COURSE_FILLS`, `TEXT_PAIRS`, `NON_TEXT_PAIRS`); `tests/unit/design/tokens.test.ts` checks theme files + contrast against it (a new colour token must be in `tokens.ts` and both theme files). Stylelint `declaration-strict-value` (not widths, not media queries).
- **Breakpoints today:** 1024 px literals in `Screen` (3), `BottomNav`, `Grid`, `Hero`, `FlashcardDeck`, `GuideSection`; 768 in `MeetTerms`; `max-width: 767.98px` in `ModeDoorRow`. Reader uses container queries 700/900. No PostCSS config, no `@custom-media`.
- **Fonts:** Literata static 400/500/600/400-italic woff2 (`static/fonts/`, `@font-face` in `design/tokens.css:16-78`).
- **Layout:** `Screen` (`top/bottom/side/nav/wide`; content 560, `wide` 1120 from 1024; `.bottom` 560), `Sidebar` (`yuki` prop, 56 px Yuki), `Grid` (1|2), `Sheet` (native dialog, 560), `Segmented`, `Select`, `Disclosure`. No menu/popover component.
- **Pieces:** `Card` (stripe, padding md/lg, `raised`, 2 px outline), `Chip`, `StatusBadge` (status words lines 16-24; "Exam-ready" also in `SessionSummary.svelte:40`, `DelightGuide.svelte:34`), `PhaseLabel` (`new: 'New'`, uppercase), `SpeechBubble` (tail left|bottom), `Yuki` (`size`, `still`), `PawTrail`, `ModeDoor`/`ModeDoorRow`, `course-map/doors.ts courseDoors`, `CourseMapPanel`, `Reader` (`paragraphsOf` in `ui/reader/mark-terms.ts`), `ExamForm` ("Save exam"), `OcclusionEditor` ("Name for screen readers", line 190), `DiagramTextEditor`.
- **Services:** `HomeService.leftOff/shelf` (no sort), `course-order.ts recentFirst`, `LearnService.topics/flow`, `learn-material.ts readScreen` → `sectionTerms` (filters `note.chunkId === chunkId`), `prompt-v2.ts` (`Giving`, `GOAL_BLOCKS` learn/study/cram, `GIVING_LABELS`, `buildPrompt`, `resumePrompt`), `import/lectures.ts normalizeFrom/sharesLecture`, `services/import-map.ts matchTopic` (first match, silent), `duplicates.ts dropDuplicateNotes`, `completeness.ts`, `KvRepo` + `KV_SCHEMAS` (`db/schemas/kv.ts:97-120`), course `color` enum `lavender|peach|sage|sky|rose|butter` (`common.ts:109`, not indexed; `db/schema.ts` is at Dexie version 3), `/dev/seed` Rich + Shelf stress.
- **Tests:** `/dev/ui` sections render light + dark panes (`GuideSection`); `visual.spec.ts` (10 section ids, mobile only); `layout.spec.ts` `@both`; Playwright projects mobile 360×740, laptop 1280×720.

## Where spec, DESIGN.md and code disagree (spec wins; fixed in step 0 or the step named)
1. DESIGN §6 "no soft drop shadows", 2 px card outline → A4 soft shadow + 1 px line-strong border.
2. DESIGN §5 labels 12 px, Courier caps everywhere → A3 13 px min, Courier caps only one eyebrow per card/section.
3. DESIGN §5 body 17/1.5, reader 1.55, 45-65ch (desktop 60-70) → A3 17/18, reading 1.6, UI 1.45, 68ch.
4. DESIGN §10 max 1280, two columns from 768 → A2 1180 container, breakpoint tokens, per-screen layouts; Reader container queries → viewport breakpoint tokens.
5. HANDOFF "CSS can't read a var" → custom media at build time (Q1).
6. Literata static → 450 needs the variable font (Q2).
7. Course `color` pastel enum → A6 book colours (rule 19; Q3).
8. Play door "Coming soon" (DESIGN §7 Stamp example, Decisions row "UX fix: small ones") → hidden (Q11).
9. `SpeechBubble tail="bottom"` stacked → Yuki beside bubble; Sidebar Yuki + screen Yuki → at most one.
10. PROMPTS.md intake (giving + 3 goals) → two goals + "my own notes" tick (D).
11. PROMPTS.md:269 "update this topic" vs silent `matchTopic`; "Lecture 1" ≠ "Lecture I" (Q7, Q8).
12. Spec viewports 390×844, 1366×768, 1440×900 vs projects 360×740, 1280×720 (Q12).
13. HANDOFF Learn "Pick a topic" → straight to "Continue" (B7).
14. `routes/import/+page.svelte` 314 lines (> 300) → split in 2e.
15. Part E is likely an import cause (`build-structure.ts:180`: `@topic` + plain lines = map entry, previous topic stays open), not `sectionTerms`.

## Checklist
Each step ends at a checkpoint: commit, a row in the Checkpoint log, the CHECKPOINT line, stop. Test tiers per CLAUDE.md rule 13; `npm run build:test` before any e2e; commits ≤ ~40 files.

- [x] Plan → WIP + Decisions rows (this commit)
- [x] **0. DESIGN merge + breakpoint tokens (checkpoint a)**
  - [x] Merge Part A into DESIGN.md: §4.1 Book colours (A6), §5 type (A3), §6 spacing/depth (A3/A4), §7 component rows (Card, ListRow, BookCard, YukiSays, Eyebrow, Menu, Stepper, StickyFooter, WalkthroughCard, ZoomFrame, DiagramRows), §9 Yuki placement (A5), §10 layout (A2, question-fit), §13 Words students see (A7). Remove superseded text. `UX_FIX_PASS.md` gets "Part A merged into DESIGN.md (2026-11-24)".
  - [x] Install `postcss-custom-media` + `@csstools/postcss-global-data` (`npx -y npm@latest install -D`); `postcss.config.js`; `design/tokens/breakpoints.css` (`--tablet` 768, `--desktop` 1024, `--wide` 1280). Verified: `vitePreprocess({ script: false })` in the kit config (vite.config.ts) runs PostCSS on `<style>`; build output has only plain media queries (8× ≥1024, 1× ≥768, 1× not ≥768). Fallback not needed.
  - [x] Replace the 10 literals (`max-width: 767.98px` → `not all and (--tablet)`).
  - [x] `tests/unit/lint/breakpoints.test.ts` (no px width literal in `@media` under `src/` outside `breakpoints.css`).
  - [x] build:test; `layout.spec.ts` + `visual.spec.ts`: 24 passed, 11 load timeouts on 2 workers, all 11 passed on a 1-worker rerun incl. every screenshot (no pixel moved); UNVERIFIED row "UX pass step 0". Also stale HANDOFF line about literal breakpoints replaced.
- [x] **E. Key-terms scope bug + door count flicker (checkpoint c)**
  - [x] Reproduce (scratch test, deleted): parser + `buildPlan` are correct in every variant (one paste, notes before `@section`, map first, `@tag`). The fault is `matchTopic` (`services/import-map.ts:24`), which tries lecture overlap **before** the key: (1) same two-topic paste imported twice → Databases (`from: Lecture 2`) matches Networking (`from: Lecture 1, Lecture 2`) and an empty "Normalisation" chunk is added to Networking; (2) Networking pasted, then Databases sharing Lecture 2 → Databases' section and 2NF note silently merged into Networking. Fix here: key first, then lecture overlap, then name ("topics by key"). (2) needs the Q7 choice → step 2e. `readScreen` is already chunk-scoped (`learn-material.ts:164`). Not a bug: `tests/golden/import/full.txt` puts a 2NF cloze in the Networking deck on purpose.
  - [x] Agent: spec-test-writer (Sonnet) brief E → `tests/unit/import/section-boundaries.test.ts`: 10 tests, 2 failed before the fix, both real bugs: (a) **the cause found:** plain lines under `@topic B` made it a *map entry*, so B never opened and its notes went into A's last section; (b) the re-import key case. SPEC-GAPs resolved: plain lines under a content `@topic` are ignored, with no error (Decisions "UX pass Part E"); the re-import test checks only that notes stay in their own topic. **Open, for step 2e:** the agent reports that a `@section` with no `@read`, at the end of a reply with no `@end`, is dropped as a cut-off reply (PROMPTS §7 says this already, so no ruling is needed). Also check there whether an `@section` with no `@read` *in the middle* of a reply keeps its chunk.
  - [x] Fix: `import/map-entries.ts` (map entries are positional; used by `build-map`, `build-structure`, `completeness`) + `map-entries.test.ts` (4); `matchTopic` key first. Read-time guard `readerTerms` in `learn-material.ts` (Q10) + 3 `reader-terms.test.ts` cases. Decisions row "UX pass Part E".
  - [x] Door counts: did not reproduce on the Rich seed (scratch probe, opened directly and from Home, 1 value each). The course page now awaits `ensureCardPaths()`; `learn.spec.ts` "door counts show their final value from the first paint" (mobile: 3/3 pass).
  - [ ] HANDOFF + PROGRESS note (at step 5): courses imported before the fix keep the read-time guard and are fully fixed by re-importing.
- [ ] **1. Tokens + components in `/dev/ui`, both themes (component checkpoint)**
  - [x] 1a tokens (2026-11-30; names: `--page-container`, `--grid-gap`, `--section-gap`, `--card-padding`, `--leading-ui`, `--leading-reading`, `--para-gap`, `--measure-reading`, `--type-body-size-desktop`, `--shadow-soft` + theme `--shadow-soft-color`, `--card-border`, theme `--lamp-line` + `--lamp-line-border`; label 13 / 0.06em; overrides in `semantic.css` under `(--tablet)`/`(--desktop)`; screens shift slightly, snapshots refreshed at the end of step 1): `--page-container` 1180, gutters 16/24 (≥768), `--grid-gap` 24, body 17→18 (≥1024), `--leading-ui` 1.45, `--leading-reading` 1.6, `--para-gap` 0.8em, section 24/32, card padding 16/20, `--type-label` 13 + tracking 0.06em, `--measure-reading` 68ch, `--shadow-soft` (+ lamp value), card border 1 px line-strong, lamp line for dark fills.
  - [x] Book colours (2026-11-30, one commit; `db/course-colors.ts` `PASTEL_TO_BOOK`/`bookColorOf`/`nextBookColor`, `upgradeToV4`, `migration-v4.test.ts` (4) + `course-colors.test.ts` (2); covers + `--on-course-<name>` in `semantic.css` (same both themes; theme `--on-course` and `COURSE_FILLS` removed; `BOOK_COLORS`, `LIGHT_COVERS`, `LAMP_LINE` in `tokens.ts`); lamp line = `--l-text-soft`, ≥ 3:1 on all six dark covers (slate is the tightest); v2/v3 migration tests now expect verno 4; Phase 9 restore must use `bookColorOf` (DATA_MODEL §3.1)). Spec: base tokens, `tokens.ts BOOK_COLORS`, contrast tests (text on covers ≥ 4.5; ink border on paper for brass/blush, lamp line on dark covers ≥ 3), `CourseColorSchema` = 8 names, Dexie v4 `upgrade` (Q3 mapping), **migration test** (Q3 answer), DATA_MODEL §3.1, `COURSE_FILLS`/`Chip` follow, new-course colour assignment.
  - [ ] Literata: install `@fontsource-variable/literata` for the comparison; screenshots 400 vs 450, both themes, 1366 and 390 → **send to the user and wait for the pick** before replacing any font file. Record in DESIGN §5 + Decisions.
  - [ ] Components (step 1 list in "Decisions"): Container/PageGrid, Card, ListRow, Eyebrow, StatusBadge + PhaseLabel words, YukiSays, BookCard, Menu, SearchField, Stepper, WalkthroughCard, StickyFooter, ZoomFrame. All in `/dev/ui` both themes.
  - [ ] Unit (pure helpers) + `layout.spec.ts` + refreshed `visual.spec.ts` snapshots (look at them before committing).
- [ ] **2a Home + Welcome + walkthrough** (screen-group checkpoint): two columns ≥1024 (fits 1440×900 Rich seed), one YukiSays; Welcome sample button in view at 390×844; `WalkthroughService` kv `walkthrough {step, done}` + DATA_MODEL §5; `home.spec.ts`, `layout.spec.ts` (≤ 1 Yuki per screen).
- [ ] **2b Shelf + folders + colours + order**: `course-order.ts` (`nearestExam`, `byName`, `myOrder`), `FolderService` (kv `shelf`), `CourseService.setColor`; Shelf screen per B4/C; agent haiku brief 2b; `shelf.spec.ts`, `seed.spec.ts`, `course-map.spec.ts`, `layout.spec.ts`.
- [ ] **2c Course page + Exam prep**: A2 layouts, cheat sheet Sheet, Play hidden, "Save exam date" → "Exam date saved" → collapsed "Exam: <date> · Change"; `modes`, `course-map`, `planner`, `layout` specs.
- [ ] **2d Learn + reader + paragraphs + question screen**: `engine/paragraphs.ts splitParagraphs` (agent Sonnet brief 2d), `READING_SPLIT_OVER_WORDS` 80 / `READING_TARGET_WORDS` 60 in defaults; `LearnService.continueAt`; Change topic Sheet; "Section 2 of 6" + paws capped; reader columns by breakpoint; question screen Learn header, one small Yuki, "First time", StickyFooter; `learn`, `session`, `practice`, `layout` specs.
- [ ] **2e Import steps + two goals + re-import**: 5 steps + Stepper, Back keeps state; Learn it / Cram + own-notes tick (`Intake {goal, ownNotes, syllabus?}`), PROMPTS.md §2; `lectures.ts` 1 = I, `topicMatches`, preview choice (Q7); agent Sonnet brief 2e; `import.spec.ts`.
- [ ] **2f Editors**: DiagramRows (Q13) + Text view toggle; image editor title heading, ZoomFrame, hint, "Describe the picture (read aloud to blind users)"; `diagrams.spec.ts`.
- [ ] **2g Settings**: "Replay the walkthrough" (if not in 2a); `settings.spec.ts`.
- [ ] **3. Verify (checkpoint d)**: `npm run build:test`, `npm run verify`, read `test-results/summary.md`.
- [ ] **4. Review (checkpoint e)**: reviewer brief below, fresh session.
- [ ] **5. Handoff (checkpoint f)**: HANDOFF (new APIs; stop using `Screen wide`, `tail="bottom"`, Courier labels; **Phase 9 export must include folders, colours and My order** (kv `shelf`); Part E note), DESIGN §12, Decisions, PROGRESS, delete WIP.md. **Push only after the user confirms.**

## Agents
| Step | Agent | Owns (writes only) |
| --- | --- | --- |
| E | spec-test-writer (Sonnet) | `tests/unit/import/section-boundaries.test.ts` |
| 2b | spec-test-writer-haiku | `tests/unit/services/folder-service.test.ts`, `tests/unit/services/course-order.test.ts` (extend; keep existing `recentFirst` tests) |
| 2d | spec-test-writer (Sonnet) | `tests/unit/engine/paragraphs.test.ts` |
| 2e | spec-test-writer (Sonnet) | `tests/unit/import/lectures-match.test.ts`, `tests/unit/services/import-reimport.test.ts` |
| 4 | reviewer (Sonnet) | none |

**Brief E (Sonnet):**
> UX fix pass, Part E, workflow step 2. Write Vitest tests from the spec only. Module: the import structure builder (`src/lib/import/build-structure.ts`, through `parseImport` + `buildPlan`, or `ImportService` with fake-indexeddb as in `tests/unit/services/import-service.test.ts`). Read only: `docs/UX_FIX_PASS.md` Part E; `docs/PROMPTS.md` §3 (directives `@topic`, `@section`, `@read`, `@tag`, `@deck`, `@summary`) and §7 (parser rules); the Decisions rows "UX pass Part E" and "Import v2: topics by key". Cover: notes always belong to the topic and section they're written under — after `@topic B` (with or without a `@summary`, with or without plain lines under it), no note lands in topic A's last section; `@tag` does not move notes to another section; notes before the first `@section` of a topic belong to that topic (not the previous one); a two-topic paste (Networking: OSI section with TCP/UDP; Databases: normalisation with 2NF/partial dependency) gives each section only its own notes. Also (via `ImportService`, fake-indexeddb): importing the same two-topic paste twice (Networking `from: Lecture 1, Lecture 2`; Databases `from: Lecture 2`) leaves each topic with only its own sections and notes — a topic key reopens the topic with that key, even when another topic shares a lecture. Write only the owned file. Report test counts and every SPEC-GAP with the reading you chose.

**Brief 2b (Haiku):**
> UX fix pass step 2b, plumbing tests. Modules: `src/lib/services/folder-service.ts` (kv `shelf`) and `src/lib/services/course-order.ts` (`nearestExam`, `byName`, `myOrder`; keep the existing `recentFirst` tests). Interface bodies throw; never read them. Read only: `docs/UX_FIX_PASS.md` Part C and B4 (sorts); `docs/DATA_MODEL.md` §5 row `shelf`; Decisions rows "UX pass Q6". Cover: folder names trimmed, 1–40 characters, unique ignoring case (rename to the same name with other case allowed for itself); a course in several folders or none; removing a course from a folder only removes the link; deleting a folder never touches courses; deleted courses pruned on read; unfiled courses listed under "All courses"; move up/down/top at the ends; nearest exam first, no-exam courses last (ties by name with `compareText`); A–Z by `compareText`; My order with new courses appended. Use fake-indexeddb with a unique DB per test. Write only the owned files. Report counts and SPEC-GAPs.

**Brief 2d (Sonnet):**
> UX fix pass step 2d, workflow step 2. Module: `src/lib/engine/paragraphs.ts` `splitParagraphs(text)` → `Traced<string[]>`. Read only: `docs/UX_FIX_PASS.md` B8; config `READING_SPLIT_OVER_WORDS`, `READING_TARGET_WORDS` in `src/lib/config/defaults.ts`; Decisions row "UX pass 2d paragraphs". Cover: blank-line paragraphs kept as they are (even when long); a paragraph ≤ 80 words untouched; over 80 words split at the sentence end nearest each ~60 words; never mid-sentence (one 120-word sentence stays whole); "e.g.", "i.e.", "etc.", decimals ("3.5"), initials and `?`/`!` endings handled; whitespace trimmed, no empty paragraphs; deterministic; property: joining the output with spaces equals the input's words in order. Write only the owned file. Report counts and SPEC-GAPs.

**Brief 2e (Sonnet):**
> UX fix pass step 2e, workflow step 2. Modules: `src/lib/import/lectures.ts` (`normalizeFrom`, `sharesLecture`: lecture numbers compared by value, Arabic or Roman 1–50) and `src/lib/services/import-map.ts topicMatches` (every old topic overlapping a new one), plus `ImportService` re-import behaviour (fake-indexeddb, as `tests/unit/services/import-service.test.ts`). Read only: `docs/UX_FIX_PASS.md` Part D; `docs/PROMPTS.md` §3 `from:` and the line "Topic merging on re-import"; Decisions rows "UX pass Q7", "UX pass Q8", "Import v2: topics by key". Cover: "Lecture 1" vs "Lecture I" (and "L1"? only if the spec says so — else SPEC-GAP) match; stored `from` unchanged; one overlap → an "update" choice whose commit keeps every existing card ID and review event and adds only new notes; several overlaps → the preview reports all candidates and commit without a choice is refused; "new topic" choice creates a new topic and no notes are merged; never a silent merge or duplicate. Write only the owned files. Report counts and SPEC-GAPs.

**Reviewer brief (step 4):**
> Review the UX/UI fix pass. Base commit: the WIP plan commit (see Checkpoint log row "plan"). Spec: `docs/UX_FIX_PASS.md` Parts B–E, `docs/DESIGN.md` §4.1, §5–§7, §9, §10, §13; `docs/DATA_MODEL.md` §3.1 (course colour) and §5 (kv `shelf`, `walkthrough`); Decisions rows "UX pass …". Read the diff, not whole files. Check against CLAUDE.md rules and BUILD_PLAN §15. Results: `test-results/summary.md`. Report blockers / should-fix / nits.

## Decisions (written to the Decisions log in this commit as "UX pass Q1–Q14")
All recommendations accepted by the user (2026-11-24); see BUILD_PLAN Decisions log. Additions: Q2 wait for the user's pick; Q3 migration test (every old value, unknown/missing → first free A6 colour, nothing else changes; live data); Q11 old row superseded; Part E HANDOFF/PROGRESS note.

## Not yet in the docs
- DESIGN.md merge (step 0). PROMPTS.md §2 intake (2e). DATA_MODEL §3.1 colour, §5 `shelf`, `walkthrough` (steps 1, 2a, 2b). HANDOFF rows (step 5).
