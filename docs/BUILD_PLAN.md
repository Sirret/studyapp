# Build Plan — Snowpack: Study & Cram

This is the **how**. The look and feel is in `docs/DESIGN.md`. The **what and why** is in `docs/CONCEPT.md` (section numbers below refer to it). When the two disagree, the concept wins and this plan gets fixed.

---

## 0. Principles (non-negotiable)

1. **Full engine in v1. No stubs.** Every algorithm in the concept ships in v1. A phase is done only when its pieces are complete _and tested_. Only things that don't touch the core stay out (audio, sync server, calendar import, learned reminder times, ILP optimiser — concept §20).
2. **The engine is pure TypeScript.** No DOM, no network, no `Date.now()` inside logic (time is passed in), no unseeded randomness. Every engine module is unit-tested in Vitest.
3. **One source of truth.** Reviews are an **append-only event log**. All scheduler state on a card (FSRS state, status, fragile flag, criterion progress) is a **cache rebuilt by replaying events**. Content (courses, topics, chunks, notes, cards) is merged **last-write-wins** with tombstones.
4. **Deterministic.** FSRS fuzz off. Ties broken by ID. Any shuffle (option order, distractors) uses a seeded RNG keyed by `(cardId, sessionId, attempt)`. Replaying the same events always gives the same state.
5. **Every tunable number lives in `src/lib/config/defaults.ts`** (§13). No magic numbers in code.
6. **Offline-first.** Nothing in a study session waits on the network.
7. **Fast on 3G.** App shell is small; heavy libraries are lazy-loaded on the routes that need them, and heavy work (image encoding) runs in a Web Worker. Phase 6 needed none: diagram layout is our own small engine module, and OCR, pdf.js, ELK and Svelte Flow were dropped (§7).
8. **Tests run continuously and leave a trail.** Tests run on save, on commit, on push and in CI; every run writes reports to `test-results/`; the app keeps its own local log so behaviour can be explained after the fact (§11).

---

## 1. Stack

| Concern                    | Choice                                                            | Notes                                                                           |
| -------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Language                   | TypeScript (`strict`)                                             |                                                                                 |
| Framework                  | SvelteKit + Svelte 5 (runes)                                      | `adapter-static`, SPA mode (`ssr = false`, `fallback: 'index.html'`)            |
| Storage                    | IndexedDB via **Dexie**                                           | `liveQuery` for reactive UI                                                     |
| Scheduler                  | **ts-fsrs**                                                       | Fuzz off; day-based intervals (see §6.2)                                        |
| FSRS personal optimisation | **fsrs-rs via WASM** (`fsrs-browser`)                             | Verify package availability at setup; fall back to default params if absent     |
| Validation                 | **zod**                                                           | Import text AST, export/import files                                            |
| Zip                        | **fflate**                                                        | Export/import `.zip`                                                            |
| Structured diagrams        | Own layout (`engine/diagram-layout.ts`) + SVG                     | No elkjs, no Svelte Flow (Phase 6 Q4–Q5); ELK stays the fallback if layouts look bad |
| OCR                        | none (tesseract.js tried and dropped: `docs/spikes/OCR_SPIKE.md`) | Boxes are placed by hand                                                        |
| Drag & drop                | Own small pointer-events module (preferred)                       | Must work with touch; `svelte-dnd-action` only if confirmed Svelte 5 compatible |
| PWA                        | **@vite-pwa/sveltekit** (Workbox)                                 | Precache every client file (no runtime caching, Phase 6 step 12)                            |
| IDs                        | `crypto.randomUUID()`                                             | Globally unique from day one                                                    |
| Tests                      | **Vitest** (unit + sim), **Playwright** (e2e, mobile viewport)    | Coverage via `@vitest/coverage-v8`                                              |
| Continuous testing         | **GitHub Actions** CI + **simple-git-hooks** with **lint-staged** | Hooks on commit/push; CI on every push and PR                                   |
| Lint/format                | ESLint + Prettier + `svelte-check`                                |                                                                                 |
| Hosting                    | GitHub Pages (static, `sirret.github.io/studyapp`)                | HTTPS required for service workers                                              |
| Icons                      | **lucide-svelte**                                                 | Tree-shaken, 2 px rounded stroke                                                |
| Fonts                      | Nunito (variable) + Caveat, self-hosted subset `woff2`            | Caveat lazy-loaded (DESIGN §3.2)                                                |

Do **not** add: React, three.js, a server, an AI SDK.

---

## 2. Project structure

```
src/
  lib/
    config/defaults.ts        # every tunable number (§13)
    design/tokens.css         # colour, type, spacing, motion tokens (DESIGN §3) + tokens.ts mirror
    ui/                       # shared components (DESIGN §5); ui/yuki/ = the companion
    db/
      schema.ts               # Dexie tables + indexes
      schemas/                # one zod schema per entity; types = z.infer (mirrors DATA_MODEL.md)
      repos/                  # one repository class per table: typed reads, LWW writes, tombstones
    engine/                   # PURE — no DOM, no IO
      time.ts                 # day index with rollover hour
      rng.ts                  # seeded RNG
      fsrs.ts                 # ts-fsrs wrapper, rating map, retrievability
      cardgen.ts              # note -> card variants + format paths
      criterion.ts            # 3-then-1, recall-weighted rule
      status.ts               # card status state machine
      queue.ts                # session queue + reinsertion lags
      session.ts              # phases, fixed format paths, redo-till-right
      cram.ts                 # triage, gaps, final pass, fragile cap
      acquisition.ts          # chunk flow, ordering, split flags, paths
      onenight.ts             # one-night triage plan
      planner.ts              # workload, feasibility, knapsack, least-laxity
      answers.ts              # the text answer of each card variant
      grading.ts              # normalise, Damerau-Levenshtein, collision guard, accept check
      grading-shapes.ts       # hit test, sequence LIS feedback, edge set diff
      distractors.ts          # sibling selection + ranking + first-letter bank
      replay.ts               # events -> card caches
      merge.ts                # union events, LWW content
    import/
      lexer.ts parser.ts      # text -> AST (line-numbered errors); block-parsers, compare-parser, diagram-parser
      ast.ts                  # zod schemas for the parsed blocks
      build.ts                # AST -> topics/chunks/notes/cards, as a plan with no storage
      zip.ts                  # .zip with text + images
      image-size.ts prompt.ts # resize rule; the chatbot prompt, verbatim
    transfer/
      export.ts import.ts     # scoped zip export/import, replace/merge
    diagrams/
      # as built (Phase 6): engine diagram-layout.ts, diagram-edit.ts, occlusion-edit.ts,
      # exercise-build-figure.ts; UI ui/figures/; services figure-wiring.ts
    exercises/                # one Svelte component per exercise kind
    pwa/                      # persistence, storage estimate, update prompt
    log/                      # app logger, IndexedDB ring buffer, error capture
  routes/
    +page.svelte              # Today
    course/[id]/              # course overview, topics, placement
    import/                   # paste text + attach images/zip, preview, commit
    study/[sessionId]/        # session runner
    planner/                  # exams, availability calendar, shortfall
    diagram/[noteId]/edit/    # occlusion or structured editor
    settings/                 # all toggles, export/import, offline switch
    dev/ui/                   # style guide: every component, state, theme and Yuki state (dev only)
tests/
  unit/  sim/  e2e/  golden/
  sim/scenarios/              # named scenarios (e.g. four-exams-one-week.ts)
scripts/
  test-summary.ts             # merges reports into test-results/summary.md
  bundle-check.ts             # fails if the shell exceeds SHELL_JS_BUDGET_KB
  stub-check.ts               # fails if "not implemented" remains anywhere in src/
.github/workflows/ci.yml
test-results/                 # gitignored; written by every test run
docs/
  CONCEPT.md  BUILD_PLAN.md  DATA_MODEL.md  DESIGN.md  erd.png  PROGRESS.md
  design/yuki-cozy.svg  design/screens/        # Yuki reference art; reference screenshots
.claude/agents/
  spec-test-writer.md         # writes tests from the spec before implementation
  reviewer.md                 # read-only review at the end of each phase
```

---

## 3. Data model

> **`docs/DATA_MODEL.md` is authoritative** for every table, field, payload, enum and the export format, and has the ER diagram. This section is a summary.

### 3.1 Dexie schema

```ts
db.version(1).stores({
	courses: 'id, status, examDate, updatedAt',
	topics: 'id, courseId, [courseId+order], updatedAt',
	chunks: 'id, topicId, [topicId+order], updatedAt',
	notes: 'id, courseId, topicId, chunkId, type, updatedAt',
	cards: 'id, noteId, courseId, status, due, updatedAt',
	events: 'id, ts, cardId, sessionId, type, [cardId+ts]',
	media: 'id, hash',
	sessions: 'id, startedAt, mode',
	kv: 'key', // settings, availability, deviceId, seq, lastExportAt, schemaVersion, fsrsParams, calibration
	logs: '++seq, ts, level, area', // app log ring buffer (local)
});
db.version(2).stores({}).upgrade(upgradeToV2); // Import v2: chunk titles from tags
db.version(3).stores({ media: 'id, hash, sourceHash' }); // Phase 6: re-import de-duplication
```

### 3.2 Types (abbreviated — full definitions in `DATA_MODEL.md`, implemented as zod schemas in `db/schemas/`)

```ts
type ID = string; // crypto.randomUUID()
interface Meta {
	id: ID;
	createdAt: number;
	updatedAt: number;
	deviceId: ID;
	deleted?: true;
}

interface Course extends Meta {
	name: string;
	status: 'active' | 'archived';
	examDate?: string;
	examTime?: string; // local 'YYYY-MM-DD', 'HH:mm'
	examFormat: 'recall' | 'recognition' | 'mixed';
	color: 'lavender' | 'peach' | 'sage' | 'sky' | 'rose' | 'butter';
}
interface Topic extends Meta {
	courseId: ID;
	name: string;
	order: number;
	placement: 'unread' | 'read';
	priority: 'high' | 'normal';
}
interface Chunk extends Meta {
	topicId: ID;
	order: number;
	text: string;
	words: number;
	source: 'notes' | 'generated';
	splitFlag?: true;
}

type NoteType =
	| 'keyterm'
	| 'fact'
	| 'cloze'
	| 'sequence'
	| 'compare'
	| 'scenario'
	| 'example'
	| 'diagram'
	| 'occlusion';
interface Note extends Meta {
	courseId: ID;
	topicId: ID;
	chunkId?: ID;
	type: NoteType;
	payload: NotePayload;
	priority: 'high' | 'normal';
	tags: string[];
	generated: boolean;
	check: boolean;
	accept: Record<string, string[]>; // grow-as-you-go accept list per answer key
}

interface Card extends Meta {
	noteId: ID;
	courseId: ID;
	variant: string; // e.g. 'fwd','rev','c1','row:2:col:1','edge:<id>','box:<id>','step:4'
	path: ExerciseKind[]; // fixed format path (no random formats)
	suspended: boolean;
	// ---- caches, rebuilt by replay ----
	fsrs: FsrsCardState | null;
	due?: number;
	status: CardStatus;
	fragile: boolean;
	weak: boolean;
	daysCorrect: number;
	pathStep: number;
	accuracy: { n: number; correct: number };
}
type CardStatus =
	| 'unseen'
	| 'learning'
	| 'needs-work'
	| 'provisional'
	| 'exam-ready'
	| 'secure'
	| 'one-night';

type Mode = 'acquisition' | 'cram' | 'longterm' | 'onenight';
interface ReviewEvent {
	id: ID;
	ts: number;
	deviceId: ID;
	seq: number;
	type: 'review';
	cardId: ID;
	sessionId: ID;
	mode: Mode;
	kind: ExerciseKind;
	weight: 'full' | 'recognition' | 'none';
	firstAttempt: boolean; // first attempt at this card in this session
	correct: boolean;
	responseMs: number;
	credited: boolean; // false for same-day acquisition chunk-quiz answers
	chosen?: string;
	chosenFromCardId?: ID; // logged confusion (wrong pick)
	answerText?: string; // typed answer, for accept-list review
}
// other event types: 'pretest' (never affects scheduling), 'selfRated' (self-rated lane),
// 'acceptAdded' (synonym added to accept list)
```

**Content vs. caches.** Courses/topics/chunks/notes/cards structure are content (merged LWW by `updatedAt`, then `deviceId`). Everything marked "cache" is recomputed by `replay()` and never merged directly.

### 3.3 Exercise kinds and weights

| Kind                                                                                                                                | Group               | Weight               |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------- | -------------------- |
| `cloze`, `firstLetterType`, `fadeStep`, `newInstance`                                                                               | Recall              | full                 |
| `sequence`, `parsons`, `subgoalMatch`, `occlusionType`, `occlusionDrag`, `structureRebuild`, `layerOrder`, `nodeCloze`, `edgeCloze` | Arrange / Recall    | full                 |
| `categorize`, `oddOneOut`, `whichOne`, `scenario`, `tableRow`, `pickPrinciple`                                                      | Sort & discriminate | full                 |
| `mc`, `multiSelect`, `occlusionBank`, `firstLetterBank`                                                                             | Choose              | recognition          |
| `matching`, `hotspot`, `pretest`                                                                                                    | Warm-up             | none                 |
| `flip`, `explainIt`, `blurt`, `redraw`, `exampleStudy`                                                                              | Self-rated          | none (separate lane) |

True/false is not implemented.

---

## 4. Import format

> **Superseded by `docs/PROMPTS.md` (Import v2). Kept for history.**

### 4.1 Grammar

Plain UTF-8 text, line-based. Blank lines ignored. A line starting with `@` opens a block; other lines belong to the current block.

| Directive                | Meaning                                                                             | Line syntax inside                                                 |
| ------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `@deck <name>`           | Selects/creates a **Topic** in the course chosen on the import screen               | —                                                                  |
| `@tag <name>`            | Sticky tag for following notes                                                      | —                                                                  |
| `@priority high\|normal` | Sticky priority                                                                     | —                                                                  |
| `@keyterms`              | Pre-training notes for the current chunk                                            | `term :: short meaning`                                            |
| `@read`                  | Starts a **new chunk**; following cards attach to it until the next `@read`/`@deck` | free text; `[GENERATED]` prefix → `source:'generated'`             |
| `@fact`                  | Fact notes                                                                          | `term :: definition`                                               |
| `@cloze`                 | Cloze notes                                                                         | sentence with one or more `{{answer}}` → variants c1, c2…          |
| `@sequence <name>`       | Ordered steps                                                                       | one step per line                                                  |
| `@compare`               | Comparison table                                                                    | Markdown-style rows `\| attr \| A \| B \|`; first row = item names |
| `@scenario`              | Scenario cards                                                                      | `situation :: answer`                                              |
| `@example <name>`        | Worked example                                                                      | `subgoal label :: step`                                            |
| `@diagram stack <name>`  | Layered diagram                                                                     | `layer :: role`, top to bottom                                     |
| `@diagram flow <name>`   | Box-and-arrow diagram                                                               | `A -> B : label` (label optional)                                  |
| `@occlusion <file>`      | Occlusion card from an attached image                                               | `box: <label>` lines → `unplaced` labels, placed in the editor     |
| `@coverage`              | Section list from the chatbot (older prompts)                                       | comma-separated; shown in preview, not stored as cards             |
| `@end`                   | The chatbot finished its reply                                                      | no argument, no lines; without it (or `@coverage`) the preview warns the reply may be cut off |

Any line ending in `[CHECK]` sets `check: true` (strip the marker). Unknown directives and malformed lines become **errors with line numbers**; the preview screen shows them and lets valid blocks import. Commit runs in one Dexie transaction (all-or-nothing for the valid set).

Details of the grammar (reasons in the Decisions log):

- **Separators:** `::` needs a space on each side and splits on the first one, so `std::vector :: a growable array` works.
- **`@deck`** resets `@tag` and `@priority`, and closes the current chunk. Naming a deck again in the same file adds to it. Everything except `@coverage` needs a `@deck` before it.
- **`@keyterms`** attaches to the `@read` that comes next, if only `@tag`, `@priority` or more `@keyterms` come between; otherwise to the current chunk.
- **Bad lines:** in a one-note-per-line block (`@keyterms`, `@fact`, `@cloze`, `@scenario`) a bad line drops only that line. In a one-note block (`@compare`, `@example`, `@diagram`) it drops the whole note, since a partial table or diagram would teach something wrong.
- **`@compare`** ignores the first row's corner cell, skips Markdown separator rows, and doesn't need a closing `|`.
- **`@diagram`** accepts a `source: <file>` line naming the image it was drawn from. A stack's `:: role` is optional.

### 4.2 Images and zips

The import screen accepts pasted text **plus** attached images (file picker, paste, camera via `<input type="file" accept="image/*" capture>`), or a `.zip` containing one `.txt` and its images. `@occlusion` and diagram source lines reference images by file name. Images are resized to max 1600 px on the long side, re-encoded as WebP, hashed (SHA-256) for de-duplication, and stored in `media`.

### 4.3 The chatbot prompt (ship verbatim in the app's import screen with a copy button)

```
You convert my lecture notes into study cards in a strict import format.
Read my notes as a revision tutor: decide what an exam could test, and
turn only that into cards. Fewer, better cards beat many weak ones.

INPUTS
- My notes or slides (required).
- Optionally my syllabus, past papers, or a line like "exam focus: X, Y".
  Use them only to set priority.

WHAT TO MAKE
- Work through the material section by section, in order.
- Make a card only if a good exam question could ask it: core
  definitions, how something works and why, rules, formulas, methods,
  differences between similar things, causes and effects.
- Skip: course logistics (grading, schedule, objectives, learning
  outcomes, course or lecture outlines, overviews), introductions and
  motivation that only set the scene, examples given just for colour,
  and anything that only makes sense with the slide in front of me.
- Every card must make sense on its own, months later, with no slide:
  name the subject in the question ("In a B+ tree, ..." not "It ...").
  Never write "one objective is", "the lecture lists", "the slide
  shows" or similar.
- Test understanding, not wording: ask what something is, does, or why,
  rather than blanking a filler word out of a sentence.
- Use ONLY my material. Add no outside facts and invent no examples.
- Never write the same fact twice. A topic may need several cards when
  they test different things (the order of the steps vs what each step
  does), but each fact appears once, in the one format that fits.
  A term goes in @keyterms or @fact, never both.
- If my notes are unclear or contradict each other, decide yourself: use
  the lecturer's version and say so in the question ("According to the
  lecture, ..."). Never mark anything for me to check.

GROUPING
- @deck: one per lecture or chapter, the level at which I'd say "I've
  read that". Usually 1-3 per reply; never one per slide.
- @tag: the sub-headings inside it.
- When I say "continue", repeat the exact same @deck line you were in.

PICK THE FORMAT
- term -> meaning: @fact (or @keyterms for the few terms needed to
  follow a chunk)
- a key word inside a sentence: @cloze
- steps or stages in a fixed order: @sequence (never a cloze list)
- two or more things compared on the same attributes: @compare
- a distinction applied to a situation: @scenario
- a procedure or worked problem with solution steps: @example
- a box-and-arrow or layered diagram: @diagram, one arrow per line as
  A -> B : label. Never invent nodes or arrows you can't see.

ANSWER RULES (answers are typed or picked, so keep them short)
- Every answer is clear and short, and would earn the mark in an exam.
- One card per line. "::" appears once, between question and answer.
- @fact: the definition is one plain sentence, at most about 15 words.
- @cloze: each {{ }} hides 1-3 key words, at most 3 per line. Never hide
  a whole clause or a list of items.
- @scenario: describe the situation without naming the answer. The
  answer is the short name of one concept, worded exactly as my other
  cards name it. No yes/no answers and no explanation after the answer.
- @compare: at least 2 items across the top, one attribute per row,
  every cell a short real value from my material. Leave out a row you
  cannot fill; never write placeholders like "-", "n/a" or "see above".
- Every answer contains letters or digits: write a symbol-only answer
  in words (e.g. "intersection", "less than or equal").
- @sequence and @example need at least 2 steps.

CHUNKS (for learning from cold)
- Split the material you kept into chunks of one idea each (about
  150-400 words).
- For each chunk, in order: @keyterms (2-5 terms to learn first),
  @read (the chunk in clear sentences, paraphrased), then the cards
  that test it.

IF I GIVE YOU NO NOTES (only a syllabus, topic list or past papers)
- Stay strictly within what those sources name. Start every generated
  @read with [GENERATED] so I know to check it against my course.

PRIORITY
- With a syllabus/past paper/exam focus: matching cards -> @priority high.
- Otherwise infer: anything defined, named, bolded, repeated, or listed
  as a rule -> high; supporting detail -> normal.

OUTPUT
- Output ONLY the import text: nothing before or after it, no
  commentary, no list of what you skipped, no markdown fences. One
  directive or card per line, with the line breaks kept.
- If you run out of space, stop at the end of a section; I will reply
  "continue".
- When everything is done, end the reply with a line @end.

FORMAT
@deck <topic>
@tag <subtopic>
@priority high|normal
@keyterms
term :: short meaning
@read
chunk text
@fact
term :: concise definition (paraphrased)
@cloze
sentence with the key word in {{ }}
@sequence <name>
step
@compare
| | A | B |
| attribute | value | value |
@scenario
situation :: correct answer
@example <name>
subgoal label :: step
@diagram stack <name>      (one layer per line, top to bottom)
layer :: role
@diagram flow <name>       (one arrow per line)
A -> B : arrow label
@end

Here are my notes:
[paste]
```

---

## 5. Card generation (note → cards, fixed paths)

| Note          | Cards (variants)                                   | Path (in order)                                                                                |
| ------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| keyterm       | `fwd`                                              | `mc → cloze` (pre-training)                                                                    |
| fact          | `fwd` (term→def), `rev` (def→term)                 | `mc → cloze`                                                                                   |
| cloze         | one per `{{}}`                                     | `cloze` (first-letter fallback after a miss, §6.10)                                            |
| sequence      | `seq` + `step:i` (what comes after step i, 0-based) | `sequence → parsons`; step cards `whichOne → cloze`                                            |
| compare       | `row:r` per row, `cell:r:c` per cell, `which:r`    | `tableRow`, `cloze`, `whichOne → scenario`; `pickPrinciple` fires after a set                  |
| scenario      | `fwd`                                              | `scenario` (options = table items / sibling answers)                                           |
| example       | `ex`                                               | `exampleStudy → fadeStep(1..n, backward) → newInstance`; `subgoalMatch`; `parsons` as fallback |
| diagram stack | `layers`, `layer:<id>`                             | `layerOrder`; `nodeCloze`                                                                      |
| diagram flow  | `node:<id>`, `edge:<id>`, `rebuild`                | `nodeCloze`, `edgeCloze`, `structureRebuild`                                                   |
| occlusion     | `box:<id>`                                         | `occlusionBank → occlusionType/occlusionDrag`                                                  |

`mc`/`occlusionBank` steps are offered only while the card's accuracy is below `MC_UNTIL_ACCURACY` (0.75); above it the path jumps to the recall step.

### 5.1 What each exercise shows and how it is graded (`exercise-spec.ts`, `exercise-check.ts`)

The engine turns the current card into an **exercise spec** (what to show, already shuffled with `rngFor(cardId, sessionId, attempt)`) and grades the student's **response** against it. Exercise components only render a spec and return a response; they never grade (DESIGN §13.2, layer 9). Diagram and occlusion notes, and the kinds that need a drawn diagram or image (`occlusionType`, `occlusionDrag`, `occlusionBank`, `hotspot`, `structureRebuild`, `layerOrder`, `nodeCloze`, `edgeCloze`, `redraw`), are built in Phase 6.

**Shapes.** Every spec has `kind`, `cardId`, `prompt` (the question text) and `instruction` (one short line, e.g. "Type the term"). Its `shape` is one of:

| Shape | Kinds | Spec carries | Response | Correct when |
|---|---|---|---|---|
| `type` | `cloze`, `firstLetterType`, `fadeStep`, `newInstance` | `answer`, `accepted`, `others` (the course's other answers, for the collision guard), `letter` (the first letter for `firstLetterType`, else null), `context` (lines shown above the prompt; `fadeStep` only) | `typed` | `gradeTyped` says correct (§6.10) |
| `choose` | `mc`, `pretest`, `whichOne`, `scenario`, `oddOneOut`, `pickPrinciple`, `firstLetterBank` | `options` (`text`; plus `cardId` and `answers` — the prompt of the card it is the answer of — when it came from another card), `correctIndex`, `letter` (`firstLetterBank` only, else null) | `index` | `index === correctIndex` |
| `chooseMany` | `multiSelect` | `options`, `correct` (indexes, ascending) | `indexes` | the set equals `correct` |
| `order` | `sequence`, `parsons` | `items` (shuffled texts), `correctOrder` (item indexes in the right order), `extras` (item indexes that don't belong; empty except for `parsons`) | `order` (item indexes as placed; extras left out) | `order` equals `correctOrder` exactly, so placing an extra is wrong |
| `pair` | `matching`, `subgoalMatch`, `tableRow` | `left` (fixed order), `right` (shuffled), `pairs` (the right index for each left) | `matches` (right index per left; −1 = none) | every match equals `pairs` |
| `sort` | `categorize` | `buckets`, `items` (shuffled), `bucketOf` (bucket index per item) | `placed` (bucket index per item; −1 = none) | every placement equals `bucketOf` |
| `selfRate` | `flip`, `explainIt`, `blurt` | `answer` (the text revealed), `checklist` (`text`, and for `blurt` the `cardId` each stands for) | `rating` (`again` / `hard` / `good`; `flip` only), `checked` (checklist indexes) | never graded; logged as a `selfRated` event |
| `study` | `exampleStudy` | `steps` (`subgoal`, `step`) | none | never graded; logged as a `selfRated` event |

**Prompts** (`promptFor(note, variant, rng)`): keyterm `fwd` → the meaning; fact `fwd` → the term, `rev` → the definition; cloze `cN` → the text with span N as a blank (`_____`) and the other spans filled in; `step:i` → `<name>: what comes after "<step i>"?`; `cell:r:c` → `<item c> — <attribute r>`; scenario `fwd` → the situation; `seq` → `Put the steps of <name> in order`; `row:r` → `<attribute r>: match each to its value`; `which:r` → `Which one has <attribute r>: <value>?` for one item chosen by the seeded RNG; `ex` → the example's name.

**Per kind.** When a kind can't be built for a card, the spec falls back as listed. Its `kind` is then the fallback kind, so the event logs what was really shown, and the trace says why.

| Kind | Built for and content | Fallback |
|---|---|---|
| `cloze` | Any card with a text answer (`cardAnswer`): the answer, the note's `accept[variant]`, and the other answers of the course as `others` | `flip` (no text answer) |
| `firstLetterType` | As `cloze`, plus the answer's first letter | as `cloze` |
| `firstLetterBank` | As `cloze`: `firstLetterBank`'s letter, and its bank as the options | `firstLetterType` when the bank is null |
| `mc`, `pretest` | As `cloze`: `pickDistractors` options | `cloze` with no distractor (`pretest` → `flip`) |
| `whichOne` | `step:i`: the other steps as options (`pickDistractors`). `which:r`: the note's items as options; the answer is the item the prompt chose | `mc` for other cards |
| `scenario` | Scenario `fwd`: `pickDistractors`. `which:r`: as `whichOne`, with the instruction "Pick the one that fits" | `mc` |
| `oddOneOut` | Compare `cell:r:c` in a note with ≥ 3 rows: item c's values in 3 rows (row r and the next two, wrapping) plus item (c+1 mod items)'s value in row r; the odd one is correct. It must differ from all three after normalising, and the three must be distinct | `mc` |
| `multiSelect` | Compare `cell:r:c`: "Which of these describe <item c>?" Item c's values in up to 3 rows (row r, then the following rows, wrapping) are correct; the other items' values in those rows are wrong. Duplicates after normalising are dropped, and a wrong option equal to a correct one is dropped | `mc` when no wrong option is left |
| `pickPrinciple` | Compare `row:r`: the prompt lists each item's value in row r; options are the note's attribute names, correct = attribute r, at most `MC_OPTIONS` in total, the others taken in row order after r (wrapping) | `tableRow` when the note has one row |
| `tableRow` | Compare `row:r`: left = items, right = row r's values | — |
| `categorize` | Any compare card: buckets = items; items = every value except one that appears (after normalising) under more than one item | `tableRow` on the card's own row (`row:r`, or row 0 for other variants) when fewer than 2 values are left |
| `sequence` | `seq`: the steps | — |
| `parsons` | `seq`, and `ex` (its steps): the steps plus up to `PARSONS_EXTRAS` (2) steps of other `sequence` or `example` notes of the course, in course card order, never equal to a real step after normalising | `sequence` when no extra is available |
| `subgoalMatch` | `ex`: left = the steps, right = the subgoals | — |
| `fadeStep` | `ex`: fade k (k = the number of `fadeStep` entries in the path up to and including the shown step) shows steps `0…n−k−1` with their subgoals as `context`, and asks for step `n−k` with its subgoal in the prompt; later steps are hidden. Answer = that step; `others` = the note's other steps | — |
| `newInstance` | `ex`: asks for the step of one subgoal chosen by the seeded RNG; answer = that step; `others` = the other steps | — |
| `exampleStudy` | `ex`: every step with its subgoal | — |
| `matching` | Keyterm or fact: left = terms, right = their meanings or definitions: the card's own pair first, then up to 3 other keyterm or fact notes of the same topic in note order, then of the course | `mc` when there is no other pair |
| `flip` | Any card: `answer` = its text answer; for `seq` and `ex` the steps joined in order; for `row:r` one `<item>: <value>` line per item | — |
| `explainIt` | Cloze notes: prompt = the text with every span blanked; checklist = the spans | `flip` |
| `blurt` | Any card: prompt `Recall everything you can about <title>` (the note's term, name, situation, or its first 60 characters); checklist = the text answers of the note's cards, with their `cardId` | `flip` when the checklist is empty |
| `ideaUnit` | Fact fwd typed answer: the student types, then ticks the note's keyWords. Correct if every key word is ticked. `verdictKind: 'ideaUnit'`. (Phase 8.6, SESSION_NOTES D3) | `cloze` (existing) |
| `listN` | Fact with `payload.list: true`: ask for N of M starred items; `validItems >= requiredItems` is correct. `verdictKind: 'listN'`. (Phase 8.6, SESSION_NOTES D4) | `mc` |

**Choosing the kind** (`exerciseKindFor`): the kind is `currentKind` for the card, except that a `cloze` step becomes `firstLetterBank` when the setting `spellingMode` is `firstLetter`, or when the card's previous review in this session was a wrong answer of a `type`-shape kind (§6.10 first-letter mode). A redo-till-right attempt uses the same rule with its new `attempt`, so the options reshuffle.

**Feedback** (`checkResponse(spec, response)` → `{ correct, reveal, chosen?, chosenFromCardId?, contrast?, marks }`): `reveal` is the right answer as text, one line per part for shapes with several parts. `chosen` is the normalised typed text, or the text of the chosen option(s). `chosenFromCardId` is set when a wrong choice, or a typed collision, is another card's answer, and then `contrast` is `{ chosen, answers }` for "You chose _X_ — that's the answer to _Y_" (§6.4). `marks` lists the wrong parts: misplaced item indexes (`gradeSequence`) plus any placed extras, wrong left indexes, wrong item indexes, or wrong option indexes. Self-rated and study shapes return `correct: true` and are never logged as reviews.

---

## 6. Engine specifications

Each subsection is one pure module with unit tests. "Done when" lines are the acceptance checks.

### 6.1 Time (`time.ts`)

- A study **day** runs from `DAY_ROLLOVER_HOUR` (04:00) to the next 04:00, local time, so late-night study counts for the previous day.
- `dayIndex(ts)`, `daysBetween(a, b)`, `isSameStudyDay(a, b)`. All engine functions take `now` as an argument.

### 6.2 FSRS (`fsrs.ts`)

- `fsrs(generatorParameters({ request_retention: RETENTION, enable_fuzz: false, enable_short_term: false, maximum_interval }))` — confirm exact parameter names against the installed ts-fsrs version. Short-term steps are off because our session runner handles same-day repetition.
- **Only the first attempt at a card in a session is an FSRS review.** Later attempts in that session are logged but don't touch FSRS.
- **Rating map (auto-graded, deterministic):** first-attempt correct with `weight:'full'` → `Good`; correct with `weight:'recognition'` → `Hard`; wrong → `Again`. `Easy` is never auto-assigned in v1. `weight:'none'` events never reach FSRS.
- `retrievabilityAt(card, t)` via the library's retrievability function — used by cram triage and the planner.
- **Optimisation:** once `FSRS_OPTIMISE_MIN_REVIEWS` (1000) reviews exist, run the optimiser in a worker, store `{params, version}` in `kv`, and replay. Until then, default params.

### 6.3 Criterion (`criterion.ts`)

- **First credited session** for a card (any mode) needs `CRITERION_FIRST` (3) counting corrects, reduced to `CRITERION_FIRST_REDUCED` (2) when either holds (adaptive first-session criterion):
  - **Relearning will follow:** the session is `longterm` mode, or the plan has at least `RELEARN_OVERRIDE_SESSIONS` (3) relearning sessions for the card before the exam (relearning override: Vaughn, Dunlosky & Rawson 2016; Rawson & Dunlosky 2011; see the Decisions log).
  - **Known on first try:** the card's very first attempt ever was correct (a `full` or `recognition` answer) and it had no pretest before it. When that first attempt happens inside the session, the criterion drops to 2 right after it.
- **Later sessions** need `CRITERION_LATER` (1). Acquisition chunk-quiz sessions give no credit, so for a card handed off by acquisition the next-day retest is its first credited session.
- Each review event records the card's `required` count after that answer, so replay uses exactly what the session asked for (the plan's relearning count isn't in the event log otherwise).
- Counting corrects: first attempts after each reinsertion with `weight` `full` or `recognition`.
- A review with `hinted: true` never counts toward the criterion (not even as recognition); if correct it is rated Hard for FSRS. This matches SESSION_NOTES §J.
- **Recall-weighted:** the criterion is met only if the **last** counting correct was `weight:'full'`.
- A wrong answer resets that card's count for the session.
- `none`-weight kinds never count. Self-rated events never count.
- _Done when:_ tests cover MC-only streaks not meeting criterion, reset on error, and the full-weight-final rule.

### 6.4 Session queue (`queue.ts`, `session.ts`)

- **Reinsertion lags** (`LAGS`): after a correct on a new card, reinsert at 5, then 10, then 20 cards (done at 3 counting corrects). After an error, reinsert at 3 and reset. Relearning cards: done after 1 correct; a failure reinserts at 3, requires 1 correct, and sets `weak = true` (its next cram gap becomes 1 day). If the queue is shorter than the lag, append to the end.
- **Redo-till-right:** on a wrong first try, show the answer with contrastive feedback, then make the student clear it (options reshuffled with a new seed). Only the first attempt is logged as the counting event; the clear-it attempts are logged with `firstAttempt:false`.
- **Contrastive feedback:** when the student picked a distractor that came from another card, show both cards' texts side by side ("You chose _X_ — that's the definition of _Y_").
- **Phases, not shuffle:** a session is ordered warm-up → new material → recall drilling → discrimination → cleanup (concept §6). Within a phase the format is stable; confusable cards (same `compare` note or logged confusion pair) are placed **adjacently** in the discrimination phase.
- **No skip.** There is no "I know this" action anywhere.
- Session state (queue, counts) is persisted after every answer so a closed tab resumes exactly.
- **Rounds:** a session runs in rounds of at most `ROUND_WORKING_SET` (8) cards in play, taken in plan order (phases flow across rounds). A round ends when all its cards meet the criterion, or, at the first answer that leaves no card mid-redo, after `ROUND_MAX_ANSWERS` (40) answers or `ROUND_MAX_MINUTES` (8) minutes. Unfinished cards carry over to the front of the next round with their counts; lags reinsert within the round (a shorter round appends). After each round a **round summary** offers **Continue**, **Take a break** and **Stop here**. Once `BREAK_SUGGEST_AFTER_MIN` (25) minutes have passed since the session started or the last break ended, the summary suggests a `BREAK_MIN` (5)-minute break. It is only a suggestion: never forced, never a lock (CLAUDE.md rule 11). Stop here ends the session and keeps all progress.
- **Progress dots:** the current item carries the card's counting corrects and its `required` count, shown as dots on the exercise card (DESIGN §5).

### 6.5 Status (`status.ts`)

`daysCorrect` = number of distinct study days with a counting first-attempt correct since the last lapse.

| Status        | Rule                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------- |
| `unseen`      | never studied                                                                                              |
| `learning`    | met in acquisition today; label **"New — retest tomorrow"**                                                |
| `needs-work`  | last first attempt on a later day was wrong (lapse → `daysCorrect = 0`)                                    |
| `provisional` | `daysCorrect = 1`                                                                                          |
| `exam-ready`  | `daysCorrect ≥ 2` and last review correct                                                                  |
| `secure`      | FSRS stability ≥ `SECURE_STABILITY_DAYS` (21), `fragile = false`, last review correct                      |
| `one-night`   | studied only in one-night mode; label **"One-night triage"**; never `exam-ready` until a later-day correct |

`secure` overrides `exam-ready` when its rule holds.

`weak` is never set by games (GAMES.md); only the card's own credited sessions set it (Decisions log, Fix pass A6).

### 6.6 Cram (`cram.ts`) — concept §7

- **Triage:** `R_exam` = retrievability at exam time with no further review. `R_exam ≥ SECURE_AT_EXAM` (0.95) → secure (final pass only); otherwise at-risk; never reviewed → new.
- **Feasibility:** via `planner.ts` (§6.9). If short: degrade in order — criterion 3 → 2, then reduce relearning sessions `K`, then defer lowest value-per-minute new cards (knapsack). Always shown to the student.
- **New cards:** `new_per_day = ceil(N_new / max(1, D − 1))`, also capped so new-card trials stay under `NEW_SHARE_MAX` (0.5) of a session. Introduced in the evening session; none after the evening of day D−2 when D ≥ 3; none on exam day.
- **Queue order:** priority `1 − R_exam`, lowest recall first, ties by card ID.
- **Next session gap:** `gap = clamp(round(α × daysRemaining), 1, daysRemaining − 1)`, then `min(gap, fsrsInterval)`. α by exam format: recognition 0.25, mixed 0.35, recall 0.42. Weak cards: gap 1.
- **Final pass:** evening of D−1, every in-scope card to 1 correct. **Morning top-up** (optional, time-boxed): last night's failures plus the lowest-R cards.
- **Sleep:** the plan never schedules work inside the sleep window or implies an all-nighter. When planned work is done, show a firm sleep reminder. **Never lock the student out.**
- **Cram-fragile:** after any FSRS update from a review in `mode:'cram'`, cap stability at `FRAGILE_CAP_DAYS` (2) and set `fragile = true`. Clear `fragile` on a correct review in `mode:'longterm'` whose elapsed time since the previous review is ≥ 1 day. The cap is applied inside `replay()` so it is deterministic.
- **Handback:** after the exam date the course's cards return to normal long-term scheduling.
- **The plan (`planCram`), concretely.** Days are relative: today = 0, exam day = D. R(t) for planning is taken at `now`, floored at the card's `p0`.
  - _Sessions:_ an `evening` session on each day 0..D−2 that has cards (a day with none due gets no session), a `finalPass` on day D−1, and a `morning` top-up on day D. Evening and final-pass sessions end at the sleep window's start; the morning one starts at its end and lasts at most `examMorningMinutes`. A session's `spanMinutes` is its minutes, at most the awake time (1440 − sleep length), so no session ever overlaps the sleep window. D = 0 plans only the morning top-up.
  - _Shapes:_ **D = 1** → one `finalPass` on day 0 (new cards are introduced in it) + the `morning` on day 1. **D = 2** → day 0 `evening` (at-risk and new cards), day 1 `finalPass` (every in-scope card), day 2 `morning`.
  - _New cards:_ ordered high priority first, then ID; introduced on days 0..max(0, D−2), `newPerDay` per day. The `NEW_SHARE_MAX` cap: new cards × criterion ≤ `NEW_SHARE_MAX` × the day's trial capacity, where capacity = day minutes × 60 / the mean seconds per attempt of the in-scope cards. New cards that no intro day can take are listed in `deferred`.
  - _Repeats:_ an at-risk card's first session is day 0; a new card's is its intro day. After a session on day d < D−1 it comes back on d + `nextGap(D − d, format, its FSRS interval in days or null, weak)`, at most K sessions before the final pass; a return on or after D−1 is just the final pass. Secure cards appear only in the final pass. Every in-scope card is in the final pass.
  - _Minutes:_ per card per session, attempts × seconds per attempt / 60: a new card's intro `introAttempts(k, p0)` (below), its later sessions `1 / P_LEARNED`; a reviewed card `1 / R`. A session's `minutes` = the sum × `SAFETY_MARGIN`. The morning top-up is `morningTopUp` with no failures.
  - _Feasibility and degrading:_ feasible when every day's session minutes ≤ that day's minutes; `shortfallMinutes` = Σ of the excesses. If short: criterion 3 → 2 (`criterion`), rebuild; then K down by one at a time to 1 (`relearning`), rebuilding each time; then defer new cards one at a time, lowest value per minute first (value = `PRIORITY_WEIGHT[priority] × RETENTION`, minutes = its intro minutes; ties by ID) (`deferNew`) until it fits. Still short → `feasible: false`, with the shortfall. A degradation is listed once, when first applied.
  - _Order inside a session:_ `cramOrder`.
- _Done when:_ simulation tests (§11) show D = 1…7 plans are feasible-or-flagged, deterministic, never schedule inside the sleep window, and produce the D = 1 and D = 2 shapes above.

### 6.7 Acquisition (`acquisition.ts`) — concept §8

- **Per chunk:** pre-train (keyterm cards, `mc → cloze`, no credit) → pretest (optional) → read → chunk quiz → retest tomorrow.
- **Pretest:** up to `PRETEST_MAX` (3) factual cards from the chunk, covert "tap when you have a guess, then reveal", logged as `pretest` events (no scheduling effect). One-tap skip; after `PRETEST_AUTOHIDE_SKIPS` (2) skips it hides for the session. Off in the quick path.
- **Chunk quiz:** recall formats first (`cloze`, `sequence`), `mc` only as fallback; contrastive feedback; events logged with `weight` as usual but `mode:'acquisition'` same-day events **give no FSRS credit and no criterion credit**.
- **Handoff:** at the end of the chunk, create the card's FSRS state with `due` = next study day. Status `learning`. The next-day retest is the first FSRS review; mastery is judged there.
- **Ordering:** by topic priority (high first), then by note order within the topic; procedures after their pre-training. _(Heuristic — "easy/value first"; concept §8.)_
- **Split flag:** if first-attempt accuracy on a chunk's quiz is < `SPLIT_THRESHOLD` (0.75), set `splitFlag`. If the next-day retest accuracy for that chunk is still below it, prompt the student to split the chunk (editor action), never mid-session.
- **Full vs quick path:** chosen by the planner's feasibility result (or the user setting). Quick path = pre-train → read → quiz → retest.
- **Deadline breadth pass:** first pass covers pre-training + one example per high-priority topic across all unread topics, then deepens by priority. Soft default, user-overridable.
- **Placement:** `topic.placement === 'read'` skips acquisition and sends the topic's cards straight to review.
- **Shows cost before starting:** estimated minutes from the planner's estimator, plus a step progress strip.
- **Units (`acquisitionUnits`):** one per chunk of an unread topic (its notes' cards), plus one per topic for its notes with no chunk (no read step), after the topic's chunks. Reported chunks and units with no cards are left out. Depth order: high-priority topics first, then topic order, then chunk order. Breadth (a deadline, and `deadlineOrder: 'breadth'`): the first unit of each high-priority topic first, then the rest in depth order.
- **Steps (`unitSteps`):** pretrain (the unit's `keyterm` cards) → pretest (full path and the setting on: up to `PRETEST_MAX` `fact` cards, then `cloze` cards) → read (when the unit has a chunk) → quiz (the other cards; kind `cloze` if on the card's path, else `sequence` if on it, else its current kind; recall-format cards first). An empty step is left out. Pretrain and quiz cards need `ACQ_STEP_REQUIRED` (1) correct; all answers are `mode: 'acquisition'`, `credited: false`.
- **Handoff in replay:** a card with acquisition-mode reviews and no FSRS state gets `due` = the start of the study day after its last acquisition review (`fsrs` stays `null`), so it is due tomorrow and the retest is its first FSRS review.
- **Mode choice (`todayModes`):** no exam, a past exam, or one more than `CRAM_MAX_DAYS` (7) days away → review in `longterm`; 0..7 days → `cram`. Unread material → `onenight` when the exam is tomorrow, else `acquisition`. **Long-term sessions (`longtermCards`):** due cards (not unseen) earliest due first, ties by ID, then up to `LONGTERM_NEW_PER_DAY` unseen cards of read topics in course order.

### 6.8 One-night (`onenight.ts`) — concept §9

Triage by value per minute (`valuePerMinute` in `engine/value.ts`: a unit counts as its cards with R_exam = 0) within tonight's available minutes; when no unit fits at all (late, or past the sleep start) the plan is a minimum block of `ONENIGHT_MIN_BLOCK_MIN` (45) filled the same way, taking at least the first unit, and the screen shows the sleep reminder with it → block 1 (quick-path acquisition on chosen chunks) → break (`ONENIGHT_BREAK_MIN`, 10) → block 2 (mixed re-quiz of everything from block 1) → sleep reminder → exam-morning check (re-quiz everything from the evening). Cards get status `one-night`. Hardest-from-cold material is excluded first when cutting.

**Concretely (`planOneNight`):** units in triage order — value per minute (`PRIORITY_WEIGHT[priority]` ÷ quick-path minutes) highest first, ties easier first (higher mean `p0`), then key. Greedy: a unit is chosen when block 1 so far + its minutes + `ONENIGHT_BREAK_MIN` + block 2 (one attempt per chosen card) still fit tonight's minutes; otherwise it is skipped and the next one tried. Block 2 and the morning check hold every chosen card, round-robin across the chosen units in triage order.

### 6.9 Planner (`planner.ts`) — concept §10–11

**Availability:** `{ weekdayMinutes[7], overrides: {date: minutes}[], sleepWindow: {start, end}, examMorningMinutes }`.

**Workload estimate (minutes) per card:**

```
p0[type]           default first-attempt accuracy for new cards (replaced by measured
                   per-type accuracy after CALIBRATION_MIN_ATTEMPTS attempts)
P_LEARNED          accuracy after the first attempt, and of relearning while a card has no
                   FSRS state (0.8)
intro(k, p0)      = 1 + max(0, k − p0) / P_LEARNED          first attempt at p0, the rest at P_LEARNED
new:     attempts = intro(k, p0[type]) + K / P_LEARNED      k = criterion (3, or 2 when degraded)
at-risk: attempts = K × (1 / R(t))
secure:  attempts = 1 / R(t)                                 final pass only
minutes  = attempts × secPerAttempt[kind] / 60
         + (acquisition chunks) words / READ_WPM
total    = Σ minutes × SAFETY_MARGIN                         applied once, to the total
```

Acquisition steps (pre-train, chunk quiz) cost `intro(ACQ_STEP_REQUIRED, p0)` attempts per card. `unitCost` returns `minutes` (with the margin, for the screen) and `workMinutes` (without; the planner applies the margin once to the course).

`secPerAttempt` is the user's rolling median per exercise kind, starting from defaults (§13).

**Feasibility (several deadlines, processor-demand test):** sort exams by date. For each exam _k_: `Σ work(exams 1..k) ≤ Σ availability(days before exam k) + examMorningMinutes`. The first _k_ that fails is named in the shortfall message with the gap in hours.

**Cuts (knapsack, greedy):** value = `valueOf` (`engine/value.ts`, shared with cram's degrade order and one-night triage) = `PRIORITY_WEIGHT[priority] × max(0, R_target − R_exam_without) × cards`; ratio = value ÷ minutes. For the first failing deadline, apply the degrade order, then remove lowest-ratio items among exams due by that date until it passes; repeat for later deadlines. Ties by ID.

**Daily split (least-laxity-first, re-planned daily):**

```
for each day d (today first):
  cap = availability(d)
  active = courses with exam after d and remaining work > 0
  give each active course a floor of min(DAILY_FLOOR_MIN, cap / |active|)
  then repeatedly give a BLOCK_MIN block to the course with the least laxity:
     laxity(c) = availableMinutesUntil(c.exam) − remainingWork(c)
  update remaining work, repeat until cap is used
output: today's minutes per course + a forecast for the coming days
```

**Re-plan** on the first app open of each study day and after any change to exams, availability or cards. **After an exam**, its course drops to long-term and leaves the planner.

**The planner, concretely** (`planner-work.ts`, `planner-cuts.ts`, `planner-split.ts`, `planner.ts`; nothing stored, re-derived on every read):

- _Courses:_ only courses with an exam today or later. Long-term courses (no exam ahead) stay outside the split.
- _Items:_ a review **card** (standing from cram `triage`; minutes `cardMinutes` for that standing at the knobs) or an acquisition **unit** still to learn (minutes = its `learnMinutes` + its cards as `new` cards, since the next-day retest is their first credited session).
- _Value:_ card `PRIORITY_WEIGHT[priority] × max(0, R_target − R_exam)`; unit `PRIORITY_WEIGHT[priority] × R_target × its card count` (R_exam = 0). `R_target` = `Settings.retention`. Ratio = value ÷ minutes at the current knobs; ties by course ID, then item ID.
- _Work:_ per course `ceil(Σ item minutes × SAFETY_MARGIN)`, whole minutes. Day minutes are floored; a missing day counts as 0. Today's minutes are what is left of today (availability − minutes already studied today).
- _Processor demand:_ exams sorted by exam day, then course ID. Exam k: demand = Σ work of exams 1..k; supply = Σ day minutes of the days from today to the day before its exam + `examMorningMinutes`; it fits when demand ≤ supply, shortfall = max(0, demand − supply).
- _Cuts:_ every course starts at `CRITERION_FIRST` and `RELEARN_SESSIONS_MAX`. For the first exam that doesn't fit, the courses with an exam on or before its day get `CRITERION_FIRST_DEGRADED`, then K lowered by one at a time (all of them together) to 1, then items removed lowest ratio first until that exam fits; then the next exam that doesn't fit. Each step is listed once per course (`criterion`, `relearning`, `cut`), when first applied. Cuts are suggestions the student sees; sessions still follow the per-course cram plan.
- _Daily split:_ days from today to the day before the last exam, using the work after cuts. Floor = min(`DAILY_FLOOR_MIN`, floor(cap ÷ |active|), the course's remaining); blocks = min(`BLOCK_MIN`, cap left, the course's remaining); laxity = cap left today + Σ caps of the later days before its exam − remaining; ties to the earlier exam, then course ID.
- _Edges (settled from the Phase 8 SPEC-GAPs):_ no planning days (no courses, or only an exam today) → an empty split. When 0 < cap < |active|, the floor is 0 and a course can get nothing that day ("never starved" holds when cap ≥ |active|). `criterion`/`relearning` are listed when that course's knobs changed (even with no items); `cut` when at least one of its items was removed. Lowering K takes each touched course with K > 1 down by one. Filtering out past exams is the caller's job. `examMorningMinutes` is floored like day minutes. A unit's `learnMinutes` carries no safety margin; `courseWork` applies it once.
- _Feeding the modes:_ a course's cram `dayMinutes[d]` (and its acquisition and one-night minutes) = its split minutes on day d + floor(that day's free minutes ÷ the number of courses with an exam after day d), so the shares never exceed the day.
- _Today is done_ when the day had time (availability > 0) and the minutes studied today (all courses' logged `responseMs`) have used it up; never on a day off.

_Done when:_ unit tests cover the processor-demand check (including a case where totals fit but the first deadline fails), deterministic cuts, and least-laxity never starving a course with remaining work.

### 6.10 Grading (`grading.ts`)

- **Normalise:** Unicode NFKC, lowercase, trim, collapse whitespace, strip punctuation except inside tokens like `C++`/`3NF`.
- **Fuzzy match:** Damerau–Levenshtein (optimal string alignment). Allowed edits by answer length: ≤ 4 chars → 0 (exact); 5–8 → 1; ≥ 9 → 2.
- **Collision guard:** never accept a typed answer that exactly matches **another** card's answer in the same course (stops "UDP" being accepted for "TCP"-like near misses).
- **Accept list:** after a wrong verdict the student can tap "I was right — add as accepted"; this logs `acceptAdded`, applies immediately, and the review is re-logged as correct **only if** the added string passes the collision guard.
- **First-letter mode:** after a missed typed answer, the next showing gives the first letter plus a word bank of `BANK_SIZE` (4) options **all starting with that letter**, of similar length (±3 chars), drawn from the course's answers. If fewer than 3 such candidates exist, show the letter only and require typing.
- **Hit test** for drag-label: drop point inside the target box (fractions × rendered size).
- **Sequences:** correct only if the order is exact; for feedback, mark misplaced steps using the longest increasing subsequence of the student's order.
- **Diagram rebuild:** compare the student's edge set with the reference set `{(from, to, label?)}`; correct iff equal; feedback lists missing and extra edges.

### 6.11 Distractors (`distractors.ts`)

Candidates in order: same `compare` column / same tag siblings → same topic → same course. Rank by logged confusion count with the target (desc), then by similar length, then ID. Pick `MC_OPTIONS − 1` (3). Never include an accepted synonym of the correct answer. Option order is a seeded shuffle.

### 6.12 Replay & merge (`replay.ts`, `merge.ts`)

- **Event order:** each device's events in `seq` order (a device's clock can jump back; its counter can't), devices interleaved by time: repeatedly take, among each device's next event, the one with the smallest `(ts, deviceId, seq, id)`. Within one device, `seq` ties (never expected) fall back to `ts`, then `id`. With clocks that only move forward this is exactly `(ts, deviceId, seq)`. `sortEvents` in `engine/replay.ts` is the one implementation; `compareEvents` compares two heads. `seq` is a per-device counter persisted in `kv`.
- **Event time zone:** each event stores `tzOffsetMin` (minutes east of UTC on the device when it was logged). Replay puts each event on a study day with its own offset (`dayIndex(ts, event.tzOffsetMin)`), falling back to the replay config's offset for events logged before the field existed. The acquisition handoff's `due` (start of the next study day) is computed in the offset of the acquisition event it follows. Heads of different devices always differ in `deviceId`, so `compareEvents` needs no `id`.
- **Replay:** for each card, fold its events in order through FSRS + criterion + status + fragile rules, writing the caches. Replay is pure: `replay(events, notes, config) → caches`.
- **Merge:** events = union by `id`; content records = last-write-wins by `(updatedAt, deviceId)`; a tombstone (`deleted: true`) wins over an older edit. Then replay affected cards.
- _Done when:_ property tests prove `merge(a,b) = merge(b,a)`, `merge(a,a) = a`, and `replay(merge(a,b))` is identical regardless of import order.

---

## 7. Diagrams — concept §13

As built in Phase 6 (2026-11-24). The original plan (OCR in the editor, ELK in a worker, a Svelte Flow canvas, PDF import) was replaced by the user's scope and two spikes: Decisions log rows "Phase 6 scope", "Phase 6 Q1–Q13", "Phase 6 step 1 result" (PDF no-go, `docs/spikes/PDF_SPIKE.md`) and "Phase 6 step 10 result" (OCR no-go, `docs/spikes/OCR_SPIKE.md`).

### 7.1 Image occlusion

- **Getting the image in:** upload, paste a screenshot or take a photo (Manual mode "Image (hide parts)"), or an import zip of the `.txt` plus its images (`@occlusion <file>`, optional `box: <label>` lines). File names match by `imageKey`: case, spaces, underscores, hyphens and the final extension are ignored; two images in one zip with the same key are an error. Missing images skip the block and show "N images not found: …". No PDF or pptx import.
- **Storage:** re-encoded in a Web Worker (`services/image-encode.worker.ts`, page fallback with progress): EXIF orientation baked in, long side `IMAGE_MAX_PX` (2000), WebP, else JPEG (Safari/iPhone). `media.sourceHash` (original bytes) de-duplicates re-imports; the first image save asks for persistent storage; a full disk gives `OUT_OF_SPACE_MESSAGE` (`services/storage-guard.ts`). Boxes are fractions of image width/height: `{id, x, y, w, h, label}`; `box:` labels not yet placed are `unplaced` (no cards).
- **Editor** (`/course/<id>/image/<noteId>`, `OcclusionEditor`): draw a box by drag or tap-to-place a default-size box; move/resize by drag or step buttons; label input; tray of `unplaced` labels to tap-place; per-image hide mode. Boxes are placed by hand (no OCR). An unlabelled box makes no card.
- **Rendering:** `<img>` with HTML boxes placed by percentage (real buttons with names), the same scaling as a `viewBox 0 0 1 1` overlay.
- **Modes:** hide one (default) / hide all, set **per image** in the editor (`payload.hide`), not app-wide.
- **Answering:** path `occlusionBank → occlusionDrag → occlusionType`. Bank options come only from the same image's boxes (below `OCCLUSION_BANK_MIN_OPTIONS` it falls back to type) and count as recognition. Drag (`place` shape) shows every box covered, is graded by `hitTest` or tap-a-box, and falls back to type with one box. Type uses `gradeTyped` with the collision guard among the image's labels.

### 7.2 Structured diagrams

- **Model:** `{kind: 'stack' | 'flow', name, nodes: {id, label, role?}[], edges: {id, from, to, label?}[], layout?, sourceMediaId?}`. Node IDs are generated; labels are display text.
- **Layout:** `engine/diagram-layout.ts`, our own pure layered layout (longest-path layers + barycentric ordering, `DIAGRAM_LAYOUT_SWEEPS`; stacks vertical). Above `DIAGRAM_MAX_NODES` / `DIAGRAM_MAX_EDGES` the figure says "too big to draw, edit as text". No elkjs (it stays the fallback if real diagrams look bad).
- **Editing:** text first (`/course/<id>/diagram/<noteId>`, `DiagramTextEditor`): the import arrow grammar, a live read-only drawing, per-line errors, and a rename list. `mergeDiagram` keeps node IDs by `nodeKey` (normalised label) and edge IDs by (from, to); a rename through `renameNode` keeps the ID, so cards keep their history (rule 7). No Svelte Flow canvas (a later option).
- **Exercises:** `nodeCloze`, `edgeCloze` (asks for the label, or the target node when the arrow has none), `structureRebuild` (`connect` shape: tap source then target; graded on from→to with `gradeEdgeSet`; a wrong rebuild shows missing/extra and redo-till-right repeats it; no peel-off cards), `layerOrder` (`gradeSequence`).
- **"Show original"** after answering when `sourceMediaId` is set.
- **Re-import:** an identical diagram, or an occlusion note on an image already in the course, is skipped; a changed diagram with the same name is imported as a new note and listed ("changed diagram: kept both").

Not built: `hotspot` and `redraw` still fall back; trees, ER diagrams and tables use image occlusion for now; sequences as stacks (SESSION_NOTES D6) are out of scope. Both editors are lazy routes (`services/figure-wiring.ts`); every client file stays precached so they work offline.

---

## 8. Data transfer & offline — concept §18–19

### 8.1 Export (`.zip`)

```
manifest.json   { formatVersion, appVersion, exportedAt, deviceId,
                  scope: 'all' | { courseIds: ID[] }, includesProgress: boolean }
data.json       courses, topics, chunks, notes, cards (content fields only),
                events (only if includesProgress), settings + availability (only if scope 'all')
media/<id>.webp
```

Validated with zod on both sides.

### 8.2 Import

- **Replace:** scope `all` → wipe and restore. Course scope → delete only those courses (and their topics/chunks/notes/cards/events/media) and restore them; other courses untouched.
- **Merge:** §6.12.
- Without progress: cards import with empty caches (fresh schedule).
- Preview shows counts first ("1,240 cards and 3,812 reviews"); commit is one transaction.

### 8.3 Offline & storage

- "Make available offline" switch: `navigator.storage.persist()`, confirm precache complete, show "✓ Ready offline" (or the reason if denied).
- Settings shows `navigator.storage.estimate()` usage.
- **Archive course:** export that course (with progress) → delete it locally → keep a stub course record `{name, status:'archived'}` for the list.
- **Backup reminder:** if `now − lastExportAt > BACKUP_REMINDER_DAYS` (7), show a non-blocking reminder.
- **Service worker:** precache the app shell; precache every client file so the editors work offline (no runtime caching since Phase 6); on a new version, show "Update available — reload".

---

## 9. Screens

> Layouts, components, states and Yuki's behaviour per screen are specified in `docs/DESIGN.md` §5–7. This table is the route map.

| Route                    | Purpose                                                                                                                                |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/` Today                | Today's plan: minutes per course, "start session", retests due, shortfall banner, sleep reminder when done                             |
| `/course/[id]`           | Topics with placement taps, statuses summary, exam date/format, start acquisition/cram                                                 |
| `/learn/[id]/[unit]`     | One acquisition or one-night unit, step by step (`?step=`): cost and progress strip, pre-train, pretest (skip), read, quiz; each session step returns here (`/study/…?back=`) |
| `/import`                | Course picker, paste text, attach images/zip, copy-prompt button, preview with errors, commit                                          |
| `/study/[sessionId]`     | Session runner: progress strip, exercise, feedback, redo, phase indicator                                                              |
| `/planner`               | Exams list, availability calendar (weekday defaults + date overrides + sleep window), feasibility per exam, cuts                       |
| `/diagram/[noteId]/edit` | Occlusion or structured editor                                                                                                         |
| `/settings`              | Retention, spelling mode, exercise toggles, occlusion mode, acquisition options, offline switch, storage usage, export/import, archive |

Mobile-first, one-handed, minimum 44 px touch targets, works at 360 px wide, all drag interactions also usable with tap-to-select alternatives.

---

## 10. Build phases

Each phase ends with its tests green. Later phases never require rewriting earlier ones. Every phase follows the workflow in `CLAUDE.md` (interface → `spec-test-writer` agent → implement → `verify` → `reviewer` agent → log), using the agent definitions in `.claude/agents/`.

### Phase status (authoritative — overrides the table below)

Rows are in build order. Order and status are maintained here. The table below is the original plan; where they disagree, this table wins.

| # | Phase | Status | Spec authority |
|---|-------|--------|----------------|
| 0–5 | Setup … Design system & exercises UI | Done | BUILD_PLAN |
| 7 | Modes | Done | BUILD_PLAN §6.6–§6.8 + Decisions log |
| 8 | Planner | Done | BUILD_PLAN §6.9 |
| — | Fix pass (tech-check + live bugs) | Done | SESSION_NOTES §A (A1–A10), §B |
| — | Import v2 | Done | PROMPTS.md |
| 8.5 | Cards & import fixes | Done | BUILD_PLAN §10 row 8.5 + SESSION_NOTES |
| — | Design reskin | Done | DESIGN.md |
| 8.6 | Learn & Practice | Done | SESSION_NOTES §C, §D, §J, §K + Decisions log "Phase 8.6" |
| 6 | Diagrams | Done | BUILD_PLAN §7 + Decisions log "Phase 6" |
| — | UX/UI fix pass | Done | `docs/UX_FIX_PASS.md` (Part A now in DESIGN.md) + Decisions log "UX pass" |
| 9 | Transfer & offline | Next | BUILD_PLAN §8 |
| 10 | Polish & ship | Not started | BUILD_PLAN §10 + §11 |
| 11 | Play | Not started | GAMES.md |

**Design status:** `DESIGN.md` (cozy, SESSION_NOTES §G) is the design spec. Every screen uses design tokens only (`src/lib/design/tokens/*`, `themes/*`) and new components go into `/dev/ui` before a screen uses them. See section 15 and CLAUDE.md rule 20.

| #   | Phase                            | Deliverables                                                                                                                                                                                                                                                                                   | Done when                                                                                                                                                                                           |
| --- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | **Setup**                        | SvelteKit + TS strict, adapter-static SPA, Vitest (+ coverage, JUnit/JSON reporters), Playwright (traces, screenshots, video on failure), PWA plugin, Dexie, `defaults.ts`, ESLint/Prettier, git hooks, CI workflow, `test-summary` and `bundle-check` scripts, app logger, `docs/PROGRESS.md` | App opens offline in a browser (empty shell); a push runs CI green and uploads reports; a deliberately failing test blocks the commit                                           |
| 1   | **Data layer**                   | Schema, types, repo helpers, IDs, device ID + seq, event log, replay skeleton, merge                                                                                                                                                                                                           | §6.12 property tests pass                                                                                                                                                                           |
| 2   | **Import**                       | Lexer/parser for every directive, zod AST, builder, image/zip handling, preview + errors, placement taps, prompt copy button                                                                                                                                                                   | Golden-file tests: sample text → exact notes/cards; malformed input → correct line errors                                                                                                           |
| 3   | **Cards & grading**              | `cardgen`, `grading`, `distractors`, seeded RNG                                                                                                                                                                                                                                                | Unit tests for every note type, fuzzy thresholds, collision guard, first-letter bank, hit test, set diff                                                                                            |
| 4   | **Engine core**                  | `fsrs`, `criterion`, `queue`, `session`, `status`, full `replay`                                                                                                                                                                                                                               | Simulated sessions reproduce documented lag/criterion/status behaviour; replay determinism test                                                                                                     |
| 5   | **Design system & exercises UI** | Tokens (light/dark/auto-night) + contrast test, fonts, `src/lib/ui` components, `Yuki` with all states, `/dev/ui` style guide; then every exercise component (§3.3) with a shared `{card, seed, onAnswer}` interface; feedback, redo-till-right, phases, interstitials                         | Contrast test passes in both themes; style guide shows every component and Yuki state; Playwright: complete a session on a mobile viewport using each exercise kind, with reduced motion on and off |
| 6   | **Diagrams**                     | Occlusion editor (manual boxes); structured model, own layout, text editor + exercises (as built: §7)                                                                                                                                                                                          | Import an OSI stack, a flow diagram and an occlusion image; study each                                                                                                                              |
| 7   | **Modes**                        | Long-term, cram (incl. fragile), acquisition (full/quick, pretest, chunk quiz, handoff, split flag), one-night                                                                                                                                                                                 | Simulation tests for D = 1…7; acquisition handoff produces next-day retests; statuses correct                                                                                                       |
| 8   | **Planner**                      | Availability calendar, estimator, processor-demand check, cuts, least-laxity split, daily re-plan, shortfall UI                                                                                                                                                                                | §6.9 tests; 4-exams-in-one-week simulation gives a feasible-or-flagged, deterministic plan                                                                                                          |
| —   | **Fix pass (SESSION_NOTES A+B)** | The tech-check fixes (`docs/SESSION_NOTES.md` §A) and the bugs found using the live app (§B) | Every item in §A and §B is fixed, with a test where the item is engine logic |
| —   | **Import v2 (PROMPTS.md)** | The import format and chatbot prompt of `docs/PROMPTS.md`, replacing §4 (parser rules in SESSION_NOTES §E) | `docs/PROMPTS.md` sample replies import with golden-file tests; old-format text still imports where PROMPTS.md says so |
| 8.5 | **Cards & import fixes**       | A "See all cards" button (after an import and on the course page) opens a Quizlet-style list of every card in a course, by topic, with search and each card's status; fix errors in place (edit keeps the card ID and history, rule 7), delete, or "this card looks wrong"; the import's skipped and unsure items link into this list; skip duplicate notes on re-import; undo an import; a "copy a fix-it prompt" for skipped parts; the import-review ideas not built in Phase 5 (preview on paste, numbered steps, Start studying after import, paste more, sample cards). Also in 8.5: show the one-night sleep reminder with the minimum block (pass `OneNightPlan.minimumBlock` through `OneNightView` to `PlanCards.svelte`, + e2e; SESSION_NOTES A1, left over from the Fix pass). Order inside 8.5: the styling of these screens first, then the prompt rule "an answer of 3 or more items becomes separate cards or a @sequence" (list answers like "Storage manager components :: a, b, c, d" are hard to type) | A student can find and fix a wrong card in under a minute without reading the raw import text; re-importing the same text adds no duplicates; an import can be undone |
| 8.6 | **Learn & Practice (SESSION_NOTES C, D, J, K)** | Learn, Practice and Exam prep doors per course; reworked exercises (matching, Meet the terms, definitions, list cards with "name N of M", reverse cards); pick-then-mode scope and micro hints; first visit and home (`docs/SESSION_NOTES.md` §C, §D, §J, §K) | As specified in SESSION_NOTES §C, §D, §J and §K |
| 9   | **Transfer & offline**           | Scoped export/import (replace/merge, progress toggle), offline switch, storage estimate, archive, backup reminder, SW update prompt, debug-log panel + log export                                                                                                                              | Round-trip tests: export → import replace → identical state; two-device merge test                                                                                                                  |
| 10  | **Polish & ship**                | Accessibility, performance budget, e2e flows, deploy to GitHub Pages                                                                                                                                                                                                                           | Shell JS ≤ `SHELL_JS_BUDGET_KB` gzipped; Lighthouse PWA checks pass on a throttled "Slow 4G" profile; installed and used offline in a laptop browser; installed on Android and used offline                                                |
| 11  | **Play (docs/GAMES.md)** | The study games in `docs/GAMES.md` | As specified in `docs/GAMES.md` |

---

## 11. Testing, continuous runs and logs

### 11.1 What is tested

- **Unit (Vitest):** every engine module. Coverage thresholds enforced in config: `src/lib/engine/**` ≥ `COVERAGE_ENGINE_MIN` (90%) lines and branches; `import/`, `transfer/`, `db/` ≥ 80%. Falling below fails the run.
- **Simulation harness (`tests/sim`):** a simulated learner whose recall follows a known forgetting curve answers sessions produced by the real engine. Named scenarios (e.g. _cold start, exam in 3 days_; _four exams in one week_; _one night_; _missed two days_) check feasibility flags, determinism (same seed → same plan), no work in the sleep window, no course starved, and statuses as specified.
- **Golden files (`tests/golden`):** import text → expected notes/cards; export → expected zip manifest and data. Changing a golden file requires a note in the commit message.
- **E2E (Playwright):** import → acquisition → next-day retest (clock mocked) → cram → export/import, at 360 × 740, plus an offline test (network disabled after first load). Functional tests run on the `mobile` project only; tests tagged `@both` (layout: no sideways scroll, main actions on screen and not cut off, every screen plus `/dev/ui`, in `tests/e2e/layout.spec.ts`) also run on `laptop` (Decisions log: e2e viewport split). A new screen gets a `@both` layout test.
- **Performance:** `scripts/bundle-check.ts` fails if the shell chunk exceeds `SHELL_JS_BUDGET_KB` or contains a heavy library (tesseract.js, pdfjs-dist, elkjs, Svelte Flow; none is installed, the guard stays).

### 11.2 When tests run (continuously)

| Trigger                          | What runs                                                                                                           | Blocks?                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Saving a file during development | `npm run test:watch` (Vitest watch mode, re-runs affected tests)                                                    | —                                     |
| `git commit` (pre-commit hook)   | lint-staged: Prettier + ESLint on staged files, `svelte-check`, Vitest `--changed` (tests related to changed files) | Yes                                   |
| `git push` (pre-push hook)       | Full unit + sim suite with coverage thresholds                                                                      | Yes                                   |
| Every push and pull request (CI) | `check` → `lint` → unit + sim with coverage → build → `bundle-check` → Playwright e2e (mobile + offline)            | Yes — deploy only from a green `main` |
| Deploy                           | GitHub Pages: `.github/workflows/pages.yml` builds and deploys every push to `main` | —                                     |

Tests are never skipped, deleted or loosened to make a run pass; a failing test is fixed or the behaviour is corrected (and, if the spec was wrong, the decision is logged in the Decisions log).

### 11.3 Test logs and reports (`test-results/`, gitignored)

Every run writes machine- and human-readable output:

| File                                                          | Produced by                                       | Contents                                                                                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test-results/unit.junit.xml`, `unit.json`                    | Vitest reporters (`default`, `junit`, `json`)     | Every test, pass/fail, duration, failure messages                                                                                                             |
| `coverage/` (HTML + `coverage-summary.json`)                  | `@vitest/coverage-v8`                             | Coverage per file vs thresholds                                                                                                                               |
| `test-results/sim/<scenario>.json`                            | Sim harness                                       | The full plan per day, each scheduling decision with its reason, metrics (predicted recall at exam, minutes used, cuts made), and the seed                    |
| `test-results/sim/<scenario>.md`                              | Sim harness                                       | A readable day-by-day summary of the same run                                                                                                                 |
| `playwright-report/` + traces, screenshots, videos on failure | Playwright                                        | Step-by-step replay of failed e2e runs                                                                                                                        |
| `test-results/bundle.json`                                    | `bundle-check`                                    | Chunk sizes vs budget                                                                                                                                         |
| **`test-results/summary.md`**                                 | `npm run test:report` (`scripts/test-summary.ts`) | One page: totals, failures with file:line, coverage vs thresholds, bundle size, sim scenario verdicts — **Claude Code reads this first after any failed run** |

CI uploads `test-results/`, `coverage/` and `playwright-report/` as build artifacts on every run (kept 14 days), so any failure can be inspected later.

### 11.4 Progress log (`docs/PROGRESS.md`, committed)

At the end of every phase (and any session that changes the engine), append an entry: date, phase, what was built, test totals and coverage from `summary.md`, decisions made, known issues. This is the memory between Claude Code sessions.

### 11.5 App logs (inside the app, on the device)

- **Engine explains itself without breaking purity.** Engine functions return `{ result, trace }`, where `trace` is a list of structured reasons (e.g. `{ rule: 'cram.gap', cardId, daysRemaining, alpha, gap }`, `{ rule: 'planner.cut', noteId, ratio }`). The engine never logs directly; callers decide what to keep.
- **Logger (`src/lib/log/`)**: levels `debug | info | warn | error`, each entry `{ ts, level, area, message, data }`. Stored in an IndexedDB ring buffer of `LOG_RING_SIZE` (2000) entries; `console` output too in development.
- **Logged by default (info):** session start/end and its plan, each planner re-plan and its shortfall result, import/export summaries (counts, errors), replay/merge runs, storage-persistence result, service-worker updates. **Debug level** (off by default, toggle in settings) adds engine traces per answer.
- **Error capture:** `window.onerror` and `unhandledrejection` write `error` entries with stack traces.
- **Debug panel** in settings: filter by level/area, "Why was this card shown?" (the trace for the current card), and **Export logs** as a `.json` file to attach to a bug report.
- **Privacy:** logs never leave the device automatically; no telemetry, no network. Log export excludes card content unless the user ticks "include card text".

### 11.6 Scripts

| Script                | Does                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `npm run test`        | Unit + sim once, with reporters                                                                                     |
| `npm run test:watch`  | Watch mode                                                                                                          |
| `npm run test:e2e`    | Playwright (mobile + offline)                                                                                       |
| `npm run test:report` | Builds `test-results/summary.md` from the latest reports                                                            |
| `npm run verify`      | Everything CI runs, locally: check → lint → stub-check → test (coverage) → build → bundle-check → e2e → test:report |

---

## 12. Evidence-to-config traceability

Every default in §13 marked _tunable_ comes from the research (concept §14–17 caveats). The app logs what's needed to tune them later: per-kind response times, first-attempt accuracy by type, same-day vs next-day accuracy, pretest gain, planned vs actual minutes. Logging only — no tuning logic in v1 beyond `secPerAttempt` and `p0` calibration.

---

## 13. Defaults (`src/lib/config/defaults.ts`)

| Name                                     | Default                                                                                                                                           | Source / note                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `APP_NAME` / `APP_SHORT_NAME`            | "Snowpack: Study & Cram" / "Snowpack"                                                                                                             | PWA manifest, page titles, header; one place to rename |
| `RETENTION`                              | 0.90                                                                                                                                              | User range 0.80–0.95; RCT favoured high targets        |
| `DAY_ROLLOVER_HOUR`                      | 4                                                                                                                                                 | Anki convention                                        |
| `CRITERION_FIRST` / `CRITERION_LATER`    | 3 / 1                                                                                                                                             | Successive relearning                                  |
| `CRITERION_FIRST_REDUCED`                | 2 | Adaptive first-session criterion (§6.3) |
| `RELEARN_OVERRIDE_SESSIONS`              | 3 | Relearning override; Vaughn et al. 2016 saw it after 4–5 sessions |
| `ROUND_WORKING_SET` / `ROUND_MAX_ANSWERS` / `ROUND_MAX_MINUTES` | 8 / 40 / 8 | Session rounds (§6.4) |
| `BREAK_SUGGEST_AFTER_MIN` / `BREAK_MIN`  | 25 / 5 | Suggested break, never forced |
| `CRITERION_FIRST_DEGRADED`               | 2                                                                                                                                                 | First cut when infeasible                              |
| `LAGS`                                   | [5, 10, 20]; error lag 3                                                                                                                          | Concept §7                                             |
| `MC_UNTIL_ACCURACY`                      | 0.75                                                                                                                                              | Competitive MC while accuracy < 75%                    |
| `MC_OPTIONS`                             | 4                                                                                                                                                 |                                                        |
| `BANK_SIZE`                              | 4                                                                                                                                                 | First-letter / occlusion banks                         |
| `FUZZY_EDITS`                            | ≤ 4 chars → 0, 5–8 → 1, ≥ 9 → 2 edits                                                                                                             | §6.10                                                  |
| `FIRST_LETTER_LENGTH_DELTA`              | 3                                                                                                                                                 | First-letter bank length filter (§6.10)                |
| `FSRS_MAXIMUM_INTERVAL_DAYS`             | 36500 | ts-fsrs default |
| `EXAM_READY_DAYS`                        | 2 | §6.5 status rule |
| `FRAGILE_SPACED_GAP_DAYS` / `MIN_CAPPED_INTERVAL_DAYS` | 1 / 1 | Fragile clears after a real ≥ 1-day gap; a capped interval is at least a day |
| `SECURE_STABILITY_DAYS`                  | 21                                                                                                                                                | Status rule (tunable)                                  |
| `SECURE_AT_EXAM`                         | 0.95                                                                                                                                              | Cram triage                                            |
| `FRAGILE_CAP_DAYS`                       | 2                                                                                                                                                 | Cram-fragile cap (tunable)                             |
| `ALPHA`                                  | recognition 0.25, mixed 0.35, recall 0.42                                                                                                         | Cepeda ridgeline (single-study split)                  |
| `NEW_SHARE_MAX`                          | 0.5                                                                                                                                               | Inferred                                               |
| `RELEARN_SESSIONS_MAX` (K)               | 3                                                                                                                                                 | Successive relearning                                  |
| `PRETEST_MAX` / `PRETEST_AUTOHIDE_SKIPS` | 3 / 2                                                                                                                                             | Reviewer decisions                                     |
| `CHUNK_WORDS`                            | 150–400                                                                                                                                           | No evidence-based optimum                              |
| `SPLIT_THRESHOLD`                        | 0.75                                                                                                                                              | Aligned with ≥75% success threshold                    |
| `READ_WPM`                               | 225                                                                                                                                               | Comprehension reading pace                             |
| `SAFETY_MARGIN`                          | 1.2                                                                                                                                               | Estimates run optimistic                               |
| `PRIORITY_WEIGHT`                        | high 3, normal 1                                                                                                                                  | Knapsack value                                         |
| `DAILY_FLOOR_MIN` / `BLOCK_MIN`          | 10 / 10                                                                                                                                           | Planner                                                |
| `PLAN_FORECAST_DAYS`                     | 7                                                                                                                                                 | Plan screen week strip                                 |
| `ONENIGHT_BREAK_MIN`                     | 10                                                                                                                                                |                                                        |
| `CALIBRATION_MIN_ATTEMPTS`               | 30                                                                                                                                                | Switch from default p0 to measured                     |
| `p0` (new-card first-attempt accuracy)   | fact 0.5, concept 0.4, procedure 0.35, diagram 0.45, comparison 0.4                                                                               | Guesses until calibrated                               |
| `secPerAttempt` defaults (s)             | mc 8, cloze 12, sequence 25, parsons 30, occlusion 10, structureRebuild 60, categorize 20, scenario 15, tableRow 25, fadeStep 30, newInstance 120 | Replaced by rolling median                             |
| `FSRS_OPTIMISE_MIN_REVIEWS`              | 1000                                                                                                                                              |                                                        |
| `IMAGE_MAX_PX`                           | 2000                                                                                                                                              | WebP re-encode                                         |
| `BACKUP_REMINDER_DAYS`                   | 7                                                                                                                                                 |                                                        |
| `SHELL_JS_BUDGET_KB`                     | 150                                                                                                                                               | Gzipped app shell                                      |
| `COVERAGE_ENGINE_MIN`                    | 90                                                                                                                                                | % lines and branches for `src/lib/engine`              |
| `LOG_RING_SIZE`                          | 2000                                                                                                                                              | App log entries kept on the device                     |

---

## 14. Things to verify at setup (don't guess)

- ts-fsrs: exact names of `enable_fuzz`, `enable_short_term`, `maximum_interval`, and the retrievability function in the installed version.
- `fsrs-browser` (fsrs-rs WASM) availability and API for optimisation.
- Drag and drop: own pointer-events code with a tap alternative everywhere (Phase 6); `@xyflow/svelte` was not adopted.
- tesseract.js: tried in Phase 6 and dropped (`docs/spikes/OCR_SPIKE.md`).
- `@vite-pwa/sveltekit` configuration for an SPA fallback with adapter-static.

## 15. Code architecture & conventions

Goal: thousands of AI-written lines that read as if one careful person wrote them, and that a reviewer can check file by file.

### 15.1 Architecture: functional core, imperative shell

```mermaid
flowchart TD
  UI["routes/ + components (Svelte)<br/>presentation only"] --> SVC
  SVC["services (classes)<br/>SessionController, PlannerService,<br/>TransferService, OcrService, LayoutService, Logger"] --> ENG
  SVC --> REPO["db/repos (classes)<br/>one repository per table"]
  ENG["engine (pure functions)<br/>no IO, no DOM, no time, no randomness"] --> CFG["config/defaults.ts"]
  ENG --> SCH["db/schemas (zod) + types"]
  REPO --> SCH
  REPO --> DEX[("Dexie / IndexedDB")]
```

- **Dependency direction is one-way:** UI → services → (engine, repos) → schemas/config. The engine never imports services, repos, Svelte or Dexie. UI never imports Dexie or repos directly — only services.
- **Enforced by lint** (`eslint-plugin-boundaries` or `import/no-restricted-paths`), so a wrong import fails the commit hook.

### 15.2 Where OOP is used and where it isn't

| Thing                                        | Style                                                                                                                                           | Why                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Stored data (courses, cards, events…)        | **Plain typed records** — zod schema → `type X = z.infer<typeof XSchema>`                                                                       | IndexedDB and JSON drop class methods; plain records make replay, merge and export trivial and safe |
| Variants of data (note payloads, events)     | **Discriminated unions** on `type`, handled with an exhaustive `switch` ending in `assertNever`                                                 | The compiler forces every case to be handled — no ad-hoc "if it has this field" checks              |
| Engine logic (scheduling, grading, planning) | **Pure functions**, grouped in one module per concern                                                                                           | Deterministic and unit-testable; returns `{ result, trace }`                                        |
| Things with state or a lifecycle             | **Classes**: repositories, `SessionController`, `PlannerService`, `TransferService`, `OcrService` / `LayoutService` (worker wrappers), `Logger` | Encapsulate IO, workers and reactive state behind a small public API                                |
| Exercise UIs                                 | **One Svelte component per `ExerciseKind`**, all implementing the same props interface `{ card, note, seed, onAnswer }`                         | Uniform, swappable, testable                                                                        |

Rules for classes: constructor-injected dependencies (repos, clock, logger) so tests can pass fakes; no static mutable state; public methods documented; no inheritance deeper than one level (prefer composition and interfaces).

### 15.3 Types and validation

- `strict` TypeScript, **no `any`** (lint error). Use `unknown` at boundaries and parse with zod.
- **Validate at every boundary:** import text AST, export/import files, `kv` reads, worker messages. Inside the app, trust the types.
- **Expected failures return `Result<T, E>`** (`{ ok: true, value } | { ok: false, error }`) — e.g. parse errors, infeasible plans. Exceptions are only for bugs and are caught by the logger.
- **Branded ID types** (`CardId`, `NoteId`, …) so IDs can't be mixed up.

### 15.4 Naming and layout

| Item                 | Convention                                 | Example                                   |
| -------------------- | ------------------------------------------ | ----------------------------------------- |
| Modules              | `kebab-case.ts`, one concern each          | `engine/cram.ts`, `db/repos/card-repo.ts` |
| Svelte components    | `PascalCase.svelte`                        | `exercises/ClozeExercise.svelte`          |
| Svelte state modules | `*.svelte.ts` (runes)                      | `services/session-controller.svelte.ts`   |
| Types / classes      | `PascalCase`                               | `ReviewEvent`, `PlannerService`           |
| Functions            | `camelCase`, verb first                    | `planDay`, `gradeTyped`, `replayCard`     |
| Booleans             | `is/has/should` prefix                     | `isFragile`                               |
| Constants            | `UPPER_SNAKE` in `config/defaults.ts` only | `CRITERION_FIRST`                         |
| Tests                | mirror the source path                     | `tests/unit/engine/cram.test.ts`          |

### 15.5 Size and documentation limits (lint-enforced where possible)

- Files ≤ 300 lines; functions ≤ 50 lines; cyclomatic complexity ≤ 10 (ESLint `max-lines`, `max-lines-per-function`, `complexity` as errors in `engine/`, warnings elsewhere).
- Every exported function/class has a one-line JSDoc purpose plus `@see` to the spec section it implements (e.g. `@see BUILD_PLAN §6.6`, `@see DATA_MODEL §3.5`).
- No commented-out code; no `TODO` without a linked entry in `PROGRESS.md` "Known issues".

### 15.6 Commits and review

- **Conventional Commits** (`feat(engine): …`, `fix(import): …`, `test(sim): …`, `docs: …`, `refactor: …`).
- **Small, single-purpose commits** — one module or one feature step each, with its tests in the same commit.
- A change that touches a stored field updates `DATA_MODEL.md` and the zod schema **in the same commit**, plus a Dexie migration if indexes change.

---

## Decisions log

Choices this plan makes where the concept was silent. Add new ones here.

| Decision                                                                                           | Reason                                                                                   |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Added a `needs-work` status for a card whose last later-day attempt was wrong                      | The concept's four labels had no state for a lapsed card                                 |
| Auto rating map: full-weight correct → Good, recognition correct → Hard, wrong → Again; never Easy | Deterministic auto-grading; recognition is weaker evidence of recall                     |
| FSRS short-term steps off; the session runner owns same-day repetition                             | Avoids two systems scheduling the same day                                               |
| Fuzzy tolerance 0 / 1 / 2 edits by answer length, plus a collision guard                           | Short CS terms (TCP/UDP, IP/IS) must not be accepted for each other                      |
| First-letter mode falls back to "letter + type" when fewer than 3 same-letter candidates exist     | Otherwise the letter gives the answer away                                               |
| Acquisition ordering = topic priority, then note order                                             | "Easy/value first" needs a concrete, testable rule; refine once accuracy data exists     |
| `FRAGILE_CAP_DAYS = 2`, α for recall exams = 0.42                                                  | Concrete values inside the concept's ranges; tunable                                     |
| The next-day retest of an acquisition card is its first credited session (needs 3)                 | Chunk-quiz sessions give no credit, so the 3-correct first session must happen somewhere |
| Review events carry `credited` (false for same-day acquisition chunk-quiz answers)                 | Makes "no same-day credit" explicit in the data instead of inferred                      |
| Chunks can be `reported` (hidden until edited)                                                     | Implements the "report wrong" button for generated chunks                                |
| Imports use `#lib/...` with the file extension, not `$lib`                                         | SvelteKit 3 removed `$lib`; `#lib` is a Node subpath import declared in `package.json`   |
| SvelteKit config lives in `vite.config.ts` (`withPwa`), with no `svelte.config.js`                 | `@vite-pwa/sveltekit` 2 wraps the `sveltekit()` plugin                                   |
| TypeScript stays on 6.0.x                                                                          | Kit 3 needs `^6` and typescript-eslint `<6.1`; TS 7 is not usable yet                    |
| CI runs Node 24 (`.nvmrc`); Vitest 5 does not list Node 23 as supported                            | Node 23 is out of Vitest's engine range; npm 11.2 also crashes resolving a fresh install |
| `npm run preview` serves `build/` with a small script, not Kit's preview                           | Kit's preview has no `index.html`, so the service worker's precache fails there          |
| ESLint import boundaries use `regex` patterns, tested in `tests/unit/lint/`                        | Gitignore-style patterns read a leading `#` as a comment, so `#lib` rules did nothing    |
| Added `scripts/verify.ts` (runs the steps, always writes the summary)                              | `summary.md` must exist whichever step fails                                             |
| Phase 0 skipped `spec-test-writer`; tests for its tooling and logger were written directly         | User's call for the setup phase; later phases keep the full workflow                     |
| §14: ts-fsrs 6 names confirmed (`enable_fuzz`, `enable_short_term`, `maximum_interval`, `get_retrievability`) | Read from the package's types; re-check against the installed version in Phase 4 |
| `replay(events, cardIds)` takes cards, not notes; config arrives with FSRS in Phase 4               | Cards with no events still need empty caches, and `path` lives on the card               |
| Merge order: strings by code unit; event ties by `id`; full LWW ties to a tombstone, then canonical JSON | Merge must not depend on argument order or device locale                            |
| Only an event's `cardId` marks a card as affected by a merge, not `missedCardIds` or `chosenFromCardId` | Those don't change that card's caches yet; revisit if Phase 4 uses them              |
| `accuracy` counts first-attempt reviews with `weight` not `none`, whatever `credited` or `mode` says | It gates multiple choice, which depends on how the card went, not on scheduling credit  |
| `settings` and `availability` merge in Phase 9, not in `merge()`                                   | They are `kv` values with no `updatedAt`; transfer decides how they combine              |
| Reviewer runs at the end of Phase 4, scoped, or on big or repeated errors; `spec-test-writer` for risky logic only | User's call: agents are scoped helpers, and token use matters              |
| Web in a laptop or phone browser is the v1 priority; e2e runs at phone and laptop sizes            | User's call. Mobile-first layout stays (rule 10)                                         |
| ~~Installing on Android is a future item, not a v1 done-when~~ **Superseded (2026-11-24):** installed on Android and used offline IS in Phase 10's done-when (row "Phase 10 done-when adds …"); still not Phase 0 | User's call. The PWA manifest and offline support stay, so it needs no rework later      |
| §14: `fsrs-browser` 6.6 exists (`computeParameters`, 338 KB WASM) and exports a rayon thread pool  | May need cross-origin isolation headers on the host; confirm when building the optimiser |
| §14: `@xyflow/svelte` 1.7 declares Svelte 5 support; touch use and the tesseract.js worker are unverified | Both need the real code; verify in Phase 6                                     |
| Phase 2 builds `engine/cardgen.ts`, listed under Phase 3 | Phase 2's golden tests compare exact cards. Phase 3 keeps `grading`, `distractors` and the RNG |
| `spec-test-writer` skipped for the import parser and builder; golden files and tests hand-written from §4 and §5 first | It isn't on CLAUDE.md's risky-logic list, per the earlier decision to use it sparingly |
| `@keyterms` attaches to the following `@read`, when only `@tag`, `@priority` or `@keyterms` come between | §4.1 says "current chunk", but the prompt (§4.3) writes `@keyterms` before its `@read`, so "current" would be the previous chunk |
| `@deck` resets `@tag` and `@priority`; both need a `@deck` first | The concept keeps priority and tags per deck, and a sub-topic tag must not leak into the next topic. An error beats silently dropping an early `@priority` |
| Topic priority is high if any `@priority high` appears in its deck; re-importing can raise it, never lower it | §3.2 has the field but nothing set it; a smaller later import shouldn't demote a topic |
| A bad line drops one note in per-line blocks, and the whole note in `@compare`, `@example` and `@diagram` | A partial table, example or diagram would teach something wrong; the errors list says so |
| Blocks and directives are strict: an argument on `@fact` skips the block, `@Fact` is unknown | Errors with line numbers are cheap to fix; guessing is not. Markdown separator rows in `@compare` are tolerated because chatbots emit them |
| Added `notes.order` (position within a topic); read with `sortBy`, no new index or migration | IDs are random, so file order was lost, and acquisition ordering depends on note order. No stored data exists yet |
| Added optional `chunks.check` | "Any line" with `[CHECK]` includes `@read` text, and chunks had nowhere to keep it |
| `[CHECK]` on `@deck`, `@tag`, `@priority` or `@coverage` is stripped and ignored | Those records have no flag, and none of them is a study item |
| Diagram images use a `source: <file>` line inside the block; the shipped prompt is unchanged | §4.2 mentions "diagram source lines" with no syntax; the student adds it by hand. Only real use can tell if the prompt should mention it |
| Image names match by base name, ignoring case; a pasted image is named `pasted-N.<ext>` | Zips hold folders and phones change case; a pasted screenshot has no usable name |
| Attached images that no block names aren't stored; the preview lists them | Avoids unreachable blobs using up storage |
| Variants follow DATA_MODEL §4.3: `which:<r>`, `layer:<nodeId>`; `step:i` is 0-based and asks what comes after step i, so n−1 cards | §5 differed (`which:attr`, `layer:i`); row indexes and node IDs stay stable when text is edited. §5 updated |
| Example path is `exampleStudy`, one `fadeStep` per step, `newInstance`, `subgoalMatch`; occlusion is `occlusionBank`, `occlusionType` | §5 lists these loosely but `path` is a concrete list. `parsons` fallback and `occlusionDrag` are left to the session runner (Phases 4, 5) |
| Multi-table writes use `ContentStore.writeBatch`: read and validate first, then one bulk transaction | Dexie silently drops a transaction across awaited async helpers (tried and confirmed), so repository calls inside one couldn't roll back |
| Re-importing the same text adds the notes again; nothing de-duplicates them | The spec doesn't ask for it, and identity between two imports is not defined. Listed in PROGRESS known issues |
| A card's answer comes from `cardAnswer(note, variant)` in `engine/answers.ts`: keyterm `fwd` → the term; fact `fwd` → the definition, `rev` → the term; `cN` → span N; `step:i` → step i+1; `cell:r:c` → `rows[r].values[c]`; scenario → its answer; `layer:`/`node:`/`box:` → the label; `edge:` → its label, or the target node's label when unlabelled. `seq`, `row:`, `which:`, `ex`, `layers`, `rebuild` have no text answer (null) | Grading, the collision guard and distractors all need one definition. The concept's cloze hides "the key term", so a keyterm's one card asks for the term; §5 says fact `fwd` is term→def |
| Each answer has a kind: `definition` (fact `fwd`), `step` (`step:i`), `cell` (`cell:r:c`, a comparison-table value; changed in the Fix pass) or `term` (all others). Distractors and first-letter banks only draw answers of the same kind; the collision guard checks every kind | A definition is never a plausible option for a term, and vice versa. A table value ("record activity", "yes", "20 B") is a property, not a term: as `term` it was offered for term questions (SESSION_NOTES B) |
| §6.11's "same compare column" means the other items' values for the same attribute (`cell:r:*`, row `r` in DATA_MODEL §4.2). Other sibling groups: a sequence's steps, a cloze note's spans, a diagram's node labels, its edge labels, an occlusion's boxes | In the stored model items are columns, so a literal "same column" would offer the same item's other attributes, which aren't plausible |
| Distractor tiers fill in order (siblings or a shared tag → same topic → same course); confusion count, then length difference, then card ID rank within a tier. Duplicate texts (after normalising) keep the best-ranked one; the correct answer and its accepted synonyms are never options. A short pool gives fewer options, never padding | §6.11 lists both an order and a ranking; tiers first keeps options on-topic. Confusions count review events whose `chosenFromCardId` pairs the two cards, either way round |
| First-letter bank candidates use the distractor ranking (without tiers) after the letter and length filters; the letter is the first character of the normalised answer | §6.10 doesn't say which candidates win when more than 3 qualify; the same ranking keeps it deterministic and favours real confusions |
| Normalising strips punctuation and symbols from the ends of each word, except a trailing `+` or `#` (C++, C#) and a leading `.` before a letter or digit (.NET). Punctuation inside a word stays (TCP/IP, 802.11). Lengths are counted in code points after normalising | §6.10 says "except inside tokens like C++"; this is a concrete, testable reading |
| Typed grading order: exact match with the answer → exact match with an accepted string → exact match with another card's answer (wrong, `chosenFromCardId` set) → fuzzy match with the answer or an accepted string (tolerance by that string's length) → wrong. Accepted strings are under the collision guard too | The guard says "never"; an accepted string that collides still must not be accepted |
| Sequence feedback keeps the longest increasing subsequence with the earliest positions when several tie; the rest are misplaced, reported as step indexes | §6.10 doesn't break ties; earliest-placed steps read as "right so far" |
| Diagram rebuild edges are directed; labels compare after normalising, a missing label equals an empty one; duplicates collapse | §6.10's set `{(from, to, label?)}` |
| RNG: string seed parts hashed with FNV-1a (32-bit), then mulberry32; `rngFor(cardId, sessionId, attempt)` | Small, fast and fully deterministic across browsers |
| Grading edge cases: an empty typed answer is wrong; option and bank `text` is the raw answer; the first letter is lowercase (the UI may capitalise it); edge-set output keeps the first raw triple of each duplicate; an empty order is a correct sequence; a collision has `edits: null` | Settled from the `spec-test-writer` report for Phase 3; none of them changes a rule in §6.10 or §6.11 |
| `spec-test-writer` used for `grading`, `grading-shapes` and `distractors`; tests for `rng` and `answers` hand-written | Grading is on the risky-logic list; the RNG and the answer mapping are plumbing |
| §14: ts-fsrs is 6.0.0. Its legacy `fsrs()` facade is deprecated but still synchronous and FSRS-6, so the engine uses it, only inside `engine/fsrs.ts`. `get_retrievability` is now `retrievability`, and `Card.elapsed_days` is gone (removed from `FsrsCardState`) | The new `DefaultScheduler` is async and defaults to FSRS-7, which doesn't fit a pure synchronous replay. One file to change if the facade is removed. ts-fsrs 6 declares Node ≥ 24, matching CI |
| A study day is computed with a time-zone offset passed in (`tzOffsetMin`, minutes east of UTC); the engine never reads the device's zone. `ReplayService` passes the device's current offset | Keeps the engine pure and replay identical on every machine |
| A **counting** event is a credited first-attempt review with `weight` `full` or `recognition`. Only counting events change a card's session count; a wrong counting event resets it to 0. Wrong `none`-weight answers and redo attempts don't reset | §6.3 resets "on error"; an uncounted warm-up shouldn't undo progress |
| A card needs `CRITERION_FIRST` until it has met the criterion in some credited session, then `CRITERION_LATER` | An abandoned first session must not drop the card to 1 correct |
| Lag after a correct that doesn't finish the card = `LAGS[min(count, LAGS.length) − 1]` (so 5, 10, 20, then 20). "Reinsert at N" puts N other cards before it; a shorter queue appends. A wrong first attempt keeps the card at the head for redo attempts (`firstAttempt: false`) until one is correct, then reinserts it at `ERROR_LAG`. `attempt` is the number of presentations already answered (0 on first show) and goes up with every answer, so each redo reshuffles. A `none`-weight answer shows once, with no redo | §6.4 gives lags for counts 1–3 only; recognition-final cards need a 4th |
| The FSRS review of a session is the card's first counting event in that session | §6.2's "first attempt in a session", with warm-ups and uncredited answers excluded |
| A correct FSRS review in a massed mode (`cram`, `onenight`) can't raise stability above max(previous stability, `FRAGILE_CAP_DAYS`), and its interval is capped to match; the card becomes `fragile` when its stability ends ≤ `FRAGILE_CAP_DAYS`. A `longterm` correct FSRS review at least `FRAGILE_SPACED_GAP_DAYS` (1) study days after the previous review clears `fragile` | Concept §7: cram grants small, capped stability; a cram pass mustn't wipe out a card that is already stable |
| `daysCorrect` and lapses: a **lapse** is a wrong first counting event of a study day after the card's first credited day. It resets `daysCorrect`, and its day can't count. `daysCorrect` = distinct days with a counting correct after the last lapse day | Makes §6.5's "last first attempt on a later day was wrong" concrete |
| Status, first rule that holds: `unseen` (no review events; pretests and self-rated alone don't count) → `learning` (no counting events) → `one-night` (every counting event is `onenight` mode) → `needs-work` (`daysCorrect = 0`) → `secure` → `exam-ready` (last counting event correct, and `daysCorrect ≥ 2` or the latest credited session was `cram` and met its criterion) → `provisional` | Concept §7 adds "or cram criterion met" to exam-ready. `learning` lasts until the first credited review, so replay needs no `now` |
| `weak` = the card's latest credited session needed `CRITERION_LATER` and had a wrong counting event | §6.4: a failed relearn makes the next cram gap 1 day |
| `pathStep` moves past a step when a first-attempt review of that step's kind (or a later step's kind, which is what the runner showed when MC was skipped) is correct, or when a `none`-weight review or self-rated event of that kind happens. It clamps at the last step and never moves back. `currentKind` skips `mc`/`occlusionBank` once accuracy ≥ `MC_UNTIL_ACCURACY` (no attempts = 0) | §5 says cards climb a fixed path but not when they move |
| Session phases: warm-up kinds → `warmup`; new cards, `exampleStudy` and `fadeStep` → `new`; Sort & discriminate kinds → `discrimination`; the rest → `recall`. Within a phase, cards group by kind (`PHASE_KIND_ORDER`), keeping input order. Discrimination chains confusables: most confusion events, then same compare note, then input order. When the main queue empties, cards that failed this session come back once in `cleanup`, lowest retrievability first (ties by ID), each needing one more counting correct | §6.4 orders the phases but not cards inside them; concept §6 defines cleanup as weakest-first |
| `sessions.snapshot` is `{ queue, cards, clearing, cleanup }`: per card `phase`, `required`, `count`, `lastFull`, `failed`, `attempt`, `done` | The old `{ queue, counts, attempts }` couldn't resume redo-till-right, the full-final rule or cleanup. Sessions are local and none were stored yet |
| `replay(events, cards, config?)` takes `{ id, path }` per card; existing calls were updated mechanically | `pathStep` needs the path; assertions unchanged |
| Phase 4 `spec-test-writer` gaps, settled as tested: a capped interval is at least 1 day and `due` = last review + capped days; only `longterm` clears fragile, not credited acquisition; a wrong massed FSRS review isn't capped and doesn't set fragile; uncredited corrects still move `pathStep`; warm-up beats new, and new beats discrimination in `phaseFor`; confusion pairs are undirected; cleanup cards take phase `cleanup`; `daysCorrect ≥ 2` with a wrong last answer is `provisional`; a later non-cram credited session drops cram's exam-ready | None changes a rule above; each is the literal reading of a Phase 4 row |
| `spec-test-writer` used for `criterion`, `queue`, `session`, `fsrs`, `status`, `replay` and the first sim scenario; `time`, `exercise-kinds`, `hasMetCriterion` and the services tested by hand. The engine module is `exercise-kinds.ts` | The lint rule banning the UI `exercises` folder also matched an engine file named `exercises.ts` |
| Adaptive first-session criterion: `CRITERION_FIRST_REDUCED` (2) when the session is `longterm`, the plan has ≥ `RELEARN_OVERRIDE_SESSIONS` (3) relearning sessions before the exam, or the card was known on first try; else `CRITERION_FIRST` (3). Evidence checked (Consensus search, 2026-11-07): Vaughn, Dunlosky & Rawson 2016 (Memory & Cognition) show the benefit of a higher initial criterion doesn't persist across 4–5 weekly relearning sessions ("relearning override"); Rawson & Dunlosky 2011 (JEP: General) found criterion and relearning subadditive but still recommended criterion 3 then 3 relearnings. So 3 sessions is slightly below where override was shown | User's spec change. The direction is supported; the threshold of 3 is a judgement, kept tunable. `spec-test-writer` has no literature access, so the lead checked the claim |
| "Known on first try": the card's first review event ever (any mode, credited or not) is a correct `full` or `recognition` answer, with no pretest event for the card before it. A `none`-weight first review (e.g. matching) doesn't qualify. Inside a session the criterion drops to `CRITERION_FIRST_REDUCED` right after that first answer | User's spec change. Not from the relearning literature: first-try success is evidence of prior knowledge. A recognition first try can be a guess, but the full-weight-final rule still applies |
| Review events carry optional `required`: the card's criterion count after that answer. Replay and planning use it when present; without it they derive the count (`longterm` mode or known on first try → reduced; the relearning count is unknown, so not reduced for it) | The relearning-session count comes from the planner and is in no event, so replay could not otherwise match the session |
| `weak` = the card's latest credited session was a **relearning** session (the card had met the criterion before it started) with a wrong counting event. It no longer compares `required` with `CRITERION_LATER` | `required` can now be 2 in a first session and 1 in cleanup, so the count no longer identifies a relearning session |
| Rounds: the snapshot keeps `queue` (the round's cards in play), `backlog` (cards not yet in play), `round` (`index`, `startedAt`, `answers`, `ended`) and `studySince` (session start, or the end of the last break). A round never ends mid-redo. Cleanup cards go into the backlog. The student opens the next round (Continue, or after a break), so the engine never times them out | User's spec change; a working set of 8 keeps reinsertion spacing real, and the round summary is a natural break point |
| Reviewer runs on Sonnet, once at the end of each of Phases 7, 8 and 9; blockers are fixed and it reruns only if there were blockers. It reviews the diff, opening files only when the diff isn't enough, and reads `summary.md` instead of rerunning tests. Replaces the Phase 4 and "big or repeated error" rule; the pre-Phase-5 spec change gets no reviewer pass | User's call: token use |
| Rounds and adaptive-criterion `spec-test-writer` gaps, settled as tested: only `checkRoundEnd` ends a round, and ending changes only `round.ended` (unfinished cards stay in `queue` until `startRound`); after an answer the order is `applyAnswer` → `checkRoundEnd` → `startCleanup` once queue and backlog are empty; an empty plan's round 1 isn't `ended` (the service ends the session through cleanup); round and break limits use ≥; `breakMinutes` is always `BREAK_MIN`; `roundSummary.finished` counts the round's cards no longer in play; cleanup restarts a card at count 0 needing `CRITERION_LATER`; `pretested` counts only a pretest before the first review; a card with only self-rated events is still `firstEver`; an event's `required` always wins over the first-try drop | Literal readings of the rows above; none changes a rule |
| The Phase 5 design addendum is merged as DESIGN §11–13 (wolf motifs and delight, control looks, UI layers). Motifs (`Paw`, `Snowflake`, `Moon`) keep the `src/lib/ui/motifs/` folder of §11.1 and count as layer 5; Yuki lives in `src/lib/ui/components/yuki/`. Raw colours in the addendum became tokens (`--moon`, `--paw-press`, `--paw-trail`, `--lip`, `--lip-secondary`, `--tape`) | §11.1 and §13.2 named different folders; components may not use raw values |
| `Settings.haptics` is a required `boolean` (default `true` in `DEFAULT_SETTINGS`), with no zod `.default()` | Nothing stores `settings` yet. A zod default would also fill in `Course.settingsOverride` (a `.partial()` of the schema) and override the global setting |
| Phase 5: exercises are split into a pure **spec** (`buildExercise` in `engine/exercise-spec.ts`: what to show, seeded) and a **check** (`checkResponse` in `engine/exercise-check.ts`). Components take `{ spec, onAnswer }` rather than `{ card, seed, onAnswer }`; `StudyService` builds specs and re-exports the types to the UI | UI may not import the engine (lint), and grading must stay in the pure, tested layer; the seed is already applied inside the spec |
| Phase 5: diagram and occlusion notes, and the kinds that need a drawn diagram or image (`occlusionType`, `occlusionDrag`, `occlusionBank`, `hotspot`, `structureRebuild`, `layerOrder`, `nodeCloze`, `edgeCloze`, `redraw`), are built in Phase 6 with the diagram view; Phase 5's practice sessions leave those notes out | §10 lists "Svelte Flow editor + exercises" under Phase 6; these kinds can't be shown without the drawn diagram |
| Phase 5: kinds with no import content get a defined stand-in (§5.1): `newInstance` asks for the step of a subgoal (the format has no fresh problems), `pickPrinciple` asks which attribute a row's differences are about (no principle text), `scenario` on `which:r` reuses the attribute and value | The import format has no fields for new problems or principles; a real stand-in beats an exercise that can't appear. Revisit if the format grows |
| Phase 5: "I was right" logs `acceptAdded` (with `reviewEventId` only when the string passes the collision guard) and adds the string to `note.accept[variant]` through `NoteRepo`. Replay treats a review event as correct when an `acceptAdded` names it in `reviewEventId`, whatever order they arrive in. The live session keeps the wrong answer (the redo now accepts the string) | Events are append-only, so the review is re-judged rather than re-logged; DATA_MODEL already defines `reviewEventId` as "the review re-judged as correct" |
| Phase 5: `SessionService.answer` logs a `selfRated` event for self-rated kinds and a `pretest` event for `pretest`, instead of a review; the queue applies both as `none` weight (the card is done for this session) | DATA_MODEL §3.6 keeps the self-rated lane and pretests out of review events |
| Phase 5: until the modes exist (Phase 7), `StudyService.startCourse` starts a `longterm` practice session of a course: up to `PRACTICE_SESSION_CARDS` (20) live cards in topic, note and card order, leaving out diagram and occlusion notes. A dev-only option forces a kind per card, for the e2e harness | Phase 5 must run real sessions end to end; choosing cards is Phase 7's job |
| Phase 5: visual regression (`toHaveScreenshot` of `/dev/ui`) runs locally with Windows baselines; CI sets `ignoreSnapshots` until Linux baselines are generated | Font rendering differs by OS, so Windows baselines would fail on the Ubuntu runner |
| Phase 5 `spec-test-writer` gaps, settled: `TypeSpec.otherPrompts` maps each other card to its prompt, so a typed collision gets `contrast` like a wrong pick (`others` stays `{ cardId, text }`); the `firstLetterType` hint is the first letter of the normalised answer (lowercase, as for the bank); `firstLetterBank` with no text answer falls back to `flip`; `categorize` falls back to `row:r` for a `row:r` card and row 0 otherwise; `flip` joins steps or `row:r` lines with newlines; `whichOne` on `step:i` draws options with `pickDistractors` over the course's step answers; `multiSelect` has no option cap (every other item's value in the chosen rows is a wrong option); `matching` fills from the course in topic then note order; a typed answer has no `marks`; `chooseMany` marks both missed and extra options | Literal readings of §5.1; only `TypeSpec.otherPrompts` is new |
| Phase 5 e2e harness: `/dev/session` (dev and `build:test` only) imports a sample course covering every non-diagram note type (`services/dev-sample.ts`) through the real import pipeline and starts a session with one card per non-diagram kind. `StartOptions.forceKinds` sets only a card's first showing (later showings follow its path, so a card forced to a recognition kind can still meet the criterion); `cardIds` picks the cards without the practice cap. Dev builds expose the current spec as `window.__snowpackExercise` so e2e can answer correctly through the real controls | Phase 5's done-when needs a session that uses each exercise kind; the modes that schedule off-path kinds come in Phase 7 |
| Phase order is now **5 → 7 → 8 → 6 → 9 → 10** (§10's numbering is kept; only the order changes). Diagrams (Phase 6) move after Modes and Planner | User's call: a working demo first. Phases don't depend on Phase 6: practice sessions already leave diagram and occlusion notes out |
| Phase 6 must also close the import prompt's gaps (`import/prompt.ts`): (1) no word on zips — say the student puts the `.txt` and its images in one zip (a chatbot only writes text); (2) `@occlusion <file>` is missing from FORMAT; (3) the diagram `source: <file>` line isn't mentioned; (4) tell the chatbot to use the exact image file names the student lists, with `[CHECK]` on any image it can't place. Proposed spec change, to decide at the start of Phase 6: the chatbot lists visible labels as `box: <label>` lines under `@occlusion`, and import pre-fills boxes for the student to position in the editor, so an import is close to "import once, then everything is set" | User found that image and diagram imports can't be done in one go today; flow and stack diagrams already import fully from text |
| Import preview redesign, from two scoped reviews (UI-flow sceptic, student effort); what both agreed on: a summary first; problems never block, each shown as one plain line ("N parts couldn't be read and will be left out", "N cards the chatbot wasn't sure about") with the line list folded away (`Disclosure`); topics get a filled `Segmented` read/haven't-read switch (default haven't read), a line saying what each choice does, and "I've read all of these" / "Mark all unread"; coverage, unused images and generated chunks fold into "Details". New directive `@end` ends a chatbot reply; without `@end` or `@coverage` the preview warns the reply may be cut off and says to type "continue". Prompt: one `@deck` per lecture or chapter (placement is per deck), `@tag` for sub-headings, the same `@deck` repeated on "continue"; unclear points settled by the AI ("According to the lecture, ...") instead of `[CHECK]` (the parser still accepts `[CHECK]` from older prompts); output is import text only, ending in `@end`. Import e2e assertions updated to the new wording; they still check the same things | User reports: no visible placement state, code-like errors, too many small topics. Ideas from only one review are listed as later options in PROGRESS/HANDOFF, not built |
| Trash a course: an ✕ on each course card (Today) opens a `ConfirmDialog`; `CourseService.trash` calls `ContentStore.trashCourse`, which tombstones the course, its topics, chunks, notes and cards in one transaction. Study events stay (append-only) and media stays (shared by hash) | User's request. Soft deletes keep rule 6 and let the deletion merge to other devices. Archive (Phase 9) is separate: it hides a finished course but keeps it |
| Phase 8.5 (Cards & import fixes) added between 8 and 6; order is 5 → 7 → 8 → 8.5 → 6 → 9 → 10. It owns a "See all cards" screen for finding and fixing card errors, and the import ideas deferred from Phase 5's two reviews (duplicate skip, undo import, fix-it prompt, preview on paste, numbered steps, Start studying, paste more, sample cards) | User's call: fixing cards belongs in a full card list, which needs the course page (Phase 7) and statuses; the import preview only reports |
| Open, decide in Phase 9: when a course is trashed, should its review events and unused media also be purged (an explicit rule-5 exception like archive and replace import), or a separate "Delete permanently" added? Today trash keeps both; the tombstones must stay either way so the deletion merges | User's question; the answer depends on how transfer and archive work |
| Local e2e runs with 2 workers (CI unchanged) | Three full local runs had a test pass its checks and then time out while closing its browser (video recording under load); the same tests pass alone. Fewer parallel browsers removes the load without touching any assertion |
| Local e2e records no video (CI still does); traces and screenshots stay on | With 2 workers a test still timed out finalising its video on browser close; video is the main teardown cost, and the repo lives in a synced folder |
| Tests that fail only by running out of time on the slow development laptop, and pass on their own, are logged in `docs/UNVERIFIED_TESTS.md` (with its rule) and reviewed after Phase 10; a phase may close with only such failures. Wrong values, app errors and crashes are never logged there; they are bugs | User's call: the HP laptop is slow for many parallel browsers; chasing these timeouts costs time and tokens without finding bugs |
| Phase 7: the §6.9 per-card estimator is built now as `engine/estimate.ts` (cram, acquisition and one-night need it); Phase 8 adds the calendar, the multi-deadline check, cuts and the daily split on top. Seconds per attempt: calibration, else `SEC_PER_ATTEMPT` (its keys map to kinds), else `SEC_PER_ATTEMPT_DEFAULT`; R is floored at `p0` so a near-forgotten card's estimate stays finite | Cram feasibility and acquisition cost can't wait for the planner, and one estimator keeps them consistent |
| Phase 7: cram plans are re-derived from the cards' state each time (no stored plan); §6.6 "The plan, concretely" defines sessions, the D = 1 and D = 2 shapes (the spec referred to "documented shapes" that no doc held), repeats, minutes and degrading | Deterministic and testable; a stored plan would go stale after every answer |
| Phase 7: `nextGap`'s upper bound is `max(1, daysRemaining − 1)` | The spec's clamp to `daysRemaining − 1` is empty when one day remains |
| Phase 7: `NEW_SHARE_MAX` caps new trials against the session's trial capacity (minutes × 60 / mean seconds per attempt), not against the review trials | Read literally against reviews, a course with no reviews could never introduce a card |
| Phase 7: acquisition units are chunks plus one chunk-less unit per topic; pre-train and chunk-quiz cards need 1 correct (`ACQ_STEP_REQUIRED`), uncredited | Notes don't always have a chunk; the same-day quiz gives no credit, so a higher count only costs time |
| Phase 7: the acquisition handoff is a `due` cache from replay (next study day after the last acquisition review), with `fsrs` still `null` | §6.7 "create the FSRS state with `due` = next study day": replay owns caches (rule 5), and an FSRS state with no rating would be invented |
| Phase 7: mode choice per course per day (`todayModes`): review mode from the exam date (cram within `CRAM_MAX_DAYS`, long-term otherwise and after the exam), learn mode from unread material (one-night when the exam is tomorrow) | CONCEPT §8 "the student never picks a mode"; Phase 8's planner then shares minutes across courses |
| Phase 7 `spec-test-writer` gaps, settled as tested: R is floored at the card's calibrated `p0`; new cards (no FSRS) have `R_exam = 0` and sort first in `cramOrder`; `morningTopUp` drops failed IDs not among its cards; D = 0 plans are vacuously feasible; evenings with no cards are left out (§6.6 updated); session minutes are summed in card-ID order so input order can't change them; reported chunks' cards are left out, not moved to the chunk-less unit; pretest draws cards of `fact` then `cloze` notes; pretested cards are quizzed too; no retest answers → no split prompt; one-night with no units is `complete`; an exam beyond `CRAM_MAX_DAYS` still reports its `daysToExam`; unread material on exam day gets acquisition | Literal readings of §6.6–§6.8; only the empty-evening rule changed the spec text |
| Phase 7: a cram card's `relearningSessionsAhead` counts its later planned sessions including the final pass (not the morning top-up) | The final pass is a real later session that relearns the card, which is what the relearning override (adaptive criterion row) rests on |
| Phase 7 review (Sonnet, diff since 05ba8e5): no blockers. Fixed: `?back=` open-redirect weakness (`services/back-path.ts`, tested), two nits. Kept: `course-plan-service.ts` is over 300 raw lines but within the lint rule (blank lines and comments skipped, §15.5); `credited` from the in-memory mode map is safe because `submit` needs the exercise `present()` puts on screen; time-unit constants stay local (conversions, not tunables) | Reviewer findings settled per CLAUDE.md workflow step 5 |
| Phase 8: the planner is re-derived from the cards' state on every read (no stored plan); that is the "re-plan on first open each day and after any change". Concrete rules in §6.9 "The planner, concretely" and "Edges" | Same reason as the Phase 7 cram plan: deterministic, and a stored plan would go stale after every answer |
| Phase 8: only courses with an exam today or later are planned; long-term courses stay outside the daily split and Today shows them as "Keep it fresh" with their due cards | CONCEPT §10: after an exam a course "drops to long-term and its time goes to the rest" |
| Phase 8: an acquisition unit's planner work = its learning cost + its cards as `new` cards (k / p0 + K / p0); its `learnMinutes` carries no margin, `courseWork` applies `SAFETY_MARGIN` once | The next-day retest is the cards' first credited session, so its corrects are still to come; the `spec-test-writer` caught the margin being applied twice |
| Phase 8: the planner's cuts are **suggestions** shown on the Plan screen and Today; sessions still follow each course's cram plan (with its own degrade order) on the course's share | Cutting work silently would hide material the student may still want; the concept says the cut list is "always shown" |
| Phase 8: a course's share for day d = its split minutes + floor(free ÷ courses with an exam after d); cram `dayMinutes`, one-night tonight and the acquisition path use it | Leftover time must reach the cram plan (the split front-loads work), and the shares must never add up to more than the day (reviewer should-fix) |
| Phase 8: today's minutes = availability − minutes studied today, where studied = Σ `responseMs` of today's events across all courses. Today is "done" only when the day had time and it is used up; never on a day off | Re-planning mid-day must not hand out time already spent; a day off must never tell the student to rest after one answer (reviewer should-fix). Time on a no-exam course is still the student's time |
| Phase 8 `spec-test-writer` gaps, settled as tested (§6.9 "Edges"): an empty split with no planning days; "never starved" holds when cap ≥ the active courses; degradations listed when knobs change, `cut` when an item was removed; lowering K takes each touched course with K > 1 down by one; filtering past exams is the caller's job; `examMorningMinutes` is floored. It also found `courseWork` returning −0 (fixed) | Literal readings of §6.9; none changed a rule |
| Phase 8 review (Sonnet, diff 2be30c1..3 commits): no blockers. Fixed the three should-fix items (shares over the day, a second event-log read per course page, "done" on a day off). Left as `nit`: `ROUNDING_EPSILON` stays local in `planner-work.ts` (a float tolerance, not a tunable), `relearn > 1` floors, `cutFirst` mutates while probing | Reviewer findings settled per CLAUDE.md workflow step 5; not rerun (no blockers) |
| `docs/PROMPTS.md` and `docs/SESSION_NOTES.md` are newer than CONCEPT and this plan; where they disagree they win (PROMPTS: import format and chatbot prompt; SESSION_NOTES: decisions). §4 is superseded by PROMPTS.md (Import v2) and kept for history | Decisions made after the original plan, collected outside it |
| Phase order is now **Fix pass → Import v2 → 8.5 → 8.6 → 6 → 9 → 10 → 11** | SESSION_NOTES §C (8.6 before diagrams) and §A/§B (fixes first) |
| Fix pass: the tech-check fixes (planOneNight minimum block, `SAFETY_MARGIN` once, wall-time minutes, planner-set new/day, collision guard, replay seq order and `tzOffsetMin`, Settings and Courses screens…) | SESSION_NOTES §A |
| Fix pass: bugs from using the live app (paraphrased definitions marked wrong, Meet the terms quizzing first, too much ceremony, @tag titles ignored, plurals, 1024 px planner overflow…) | SESSION_NOTES §B |
| Import v2: tap-question intake, one assembled prompt, one continuous reply (@map, topics, @next, @missing, @end once), `[ADDED]` content in its own per-topic review section, partial-reply import and resume prompt; Claude only for now | SESSION_NOTES §E and §M; spec in PROMPTS.md |
| App structure: Course → Topic → Section → Cards; three doors per course (Learn, Practice, Exam prep); clocks and budgets only in Exam prep; no written or self-rated answers touch the algorithm; everything works without AI | SESSION_NOTES §C |
| Exercises: matching (recognition), Meet the terms as cards then one matching check, typed answers only for definition → term, idea-unit check for term → definition, list cards as starred checklists with "name N of M", no reverse card from a list, sounds with their own toggle | SESSION_NOTES §D |
| Pick-then-mode scope (course, optional topics or sections, then mode), micro hints never count as a first-attempt correct, several formats per card type (recall vs recognition) | SESSION_NOTES §J |
| First visit: Yuki welcome, 3-step "how it works", "Try a sample course" first (never push "add a course"); home without streak guilt | SESSION_NOTES §K |
| Phase 10 done-when adds "installed on Android and used offline" | SESSION_NOTES §A.11 |
| Play moves to a new Phase 11 (`docs/GAMES.md`); games never move FSRS | SESSION_NOTES §L |
| Still open, not decided: getting slides to the chatbot (§F, needs a stress test) and the design direction (§G) | SESSION_NOTES §F and §G |
| Fix pass (A2): estimator — a new card's first-session attempts are `introAttempts(k, p0) = 1 + max(0, k − p0) / P_LEARNED` (first attempt at p0, later ones at `P_LEARNED` = 0.8), relearning `K / P_LEARNED` while it has no FSRS state, `K / R(t)` once it has one; acquisition steps use `introAttempts(ACQ_STEP_REQUIRED, p0)`; cram later sessions of a new card `1 / P_LEARNED`. `SAFETY_MARGIN` once: `unitCost` returns `workMinutes` (no margin) and the planner uses it instead of dividing the margin back out | SESSION_NOTES A2: `k / p0` for every attempt overstated work after the first try. Tests that encoded the old formula were updated by `spec-test-writer` to the new spec |
| Fix pass (A1): one-night minimum block — when no unit fits tonight's minutes, plan a `ONENIGHT_MIN_BLOCK_MIN` (45) block (greedy, at least the first unit) and flag `minimumBlock`, so the course page shows the sleep reminder with it | SESSION_NOTES A1: the plan was empty after the sleep start; a student up the night before an exam should still get the most valuable 45 minutes, with the reminder rather than a block (rule 11) |
| Fix pass (A6): one value formula `valueOf` / `valuePerMinute` in `engine/value.ts` for cram's degrade order, the planner's cuts and one-night triage (a unit = its cards as new cards). One-night triage now weighs a unit's card count. Zero-minute work ranks first with a finite ratio | SESSION_NOTES A6: three formulas had drifted (one-night ignored card count) |
| Fix pass (A3): today's minutes used = session wall time (`studyMinutesOn` in `engine/study-time.ts`): per session, the first event's `responseMs` plus each gap to the next event, every piece capped at `IDLE_CAP_SEC` (60); events with no session don't count | SESSION_NOTES A3: Σ `responseMs` missed reading and feedback time, so Today kept offering minutes already spent |
| Fix pass (A4): a long-term course with an exam beyond `CRAM_MAX_DAYS` takes `longtermNewPerDay` new cards: `newPerDay` (as cram) on today's planner share; no exam or no share → `LONGTERM_NEW_PER_DAY` | SESSION_NOTES A4: the fixed 10/day ignored the planner, so a far exam could get more new cards than its time |
| Fix pass (A5, A9): checked, already handled; now covered by tests. D = 1 puts every read-but-unseen card in the final pass or lists it as deferred (`tests/sim/cram-final-pass.test.ts`, service test). The queue never shows a card twice in a row while another remains, except redo-till-right (property test in `queue.test.ts`) | SESSION_NOTES A5, A9 asked for tests |
| Fix pass (A7): a fuzzy match is a collision when the typed text is as close or closer (OSA edits) to another card's answer than to any of the card's own answers | SESSION_NOTES A7: a typo one edit from two answers proved nothing |
| Fix pass (A8): an `mc` with fewer than `MC_MIN_OPTIONS` (3) options moves to the card's next path step (else cloze, as before) | SESSION_NOTES A8: a 2-option choice is a coin toss |
| Fix pass (A10): replay order = each device's events by `seq`, devices interleaved by `(ts, deviceId, seq, id)` of their next events (§6.12); events store `tzOffsetMin` and replay counts each event's study day in its own offset (fallback: config). Optional field, no index change, so no Dexie version bump | SESSION_NOTES A10: a clock moved back reordered a device's own history; travel moved past events to other study days |
| Fix pass (B): a typo-accepted typed answer sets `verdict.typo`; feedback says "Counted as right, with a small typo" and labels the answer "Spelled" | SESSION_NOTES B: students didn't see the right spelling |
| Fix pass (B, UI): counts in copy go through `countOf` (`util/plural.ts`); after "Add to course" the import screen offers **Start studying** (the course page) and **Import more** (empty paste box, same course); a Learn unit is named after its `@tag` section (`unitSection`: the first tag among its cards' notes, title "Topic · Section", "part N" only without a tag) and the reader heading is that section; `Grid` columns are `minmax(0, 1fr)` and `Input` fields shrink (`min-width: 0`), fixing the planner overflow at 1024 px | SESSION_NOTES B |
| Fix pass (B, UI): without an exam date, Today's course card shows no readiness ring and says "No exam date yet" with how to get a plan; buttons that would be disabled (Start review with no cards, block 2 with nothing learnt) are replaced by a line saying when they open | SESSION_NOTES B: readiness means "ready for the exam"; a dead button explains nothing |
| Fix pass (B, UI): a study session started from a Learn unit (`/study/…?unit=1`) shows no round or session summary: a round end carries on, the step end returns to the unit. The unit's "Part done" note is the one summary ("You've met N cards in …") | SESSION_NOTES B: 2 key terms took ~6 answers and 3 summary screens |
| Import v2: a **section is a `chunks` record** (table name kept); `@section` opens one even without a `@read` (`text: ''`), with `title`, `priority` (from the `@priority` under it), `tip`, `added` (title "Added by the chatbot (check these)"). Legacy `@read` still opens an untitled section, and `@tag` names it when no `@section` is present. Acquisition skips the read step of a section with no text | PROMPTS §6, §7; one storage path for old and new imports |
| Import v2: **topics by key.** A content `@topic <key> <title> \| from: …` opens (or reopens) the topic with that key; `@deck <name>` is `@topic` with key absent and title = name. `@summary` sets the topic's summary. A topic's `from` is normalised by `normalizeFrom`: split at commas, trim, a bare roman numeral or number gets "Lecture " in front ("I" → "Lecture I"), anything else is kept as written | PROMPTS §3, §7; SESSION_NOTES §E FIX 5 |
| Import v2: **the map.** `@map` starts it; `@bigpicture`/`@habit` lines; a `@topic` with lines under it is a map entry (its lines are section titles); `@links` lines `a -> b : how` split at the first " : " (a line without " -> " or " : " is an error for that line only); `@cheat <name>` is a table in `@compare` format; `@missing` lines ("none" → no items; legacy `@coverage` too) end the map. Stored on `courses.map` (`CourseMap`, DATA_MODEL §4.6) | PROMPTS §3, §6, §7 |
| Import v2: **robust parsing.** ``` lines are ignored; when a paste has fences, lines outside them are ignored (words between pasted replies); text before the first `@` line is ignored; unknown directives (e.g. `@exam` from an older prompt) are skipped with a **warning**, never an error, and their lines are skipped. Warnings never block an import; `parseImport` returns `{ document, errors, warnings }` | PROMPTS §7; the user's brief: the datacomms fixture has `@exam` |
| Import v2: **early `@end`** ends the current topic; reading goes on (a later `@topic` opens the next). **Completeness:** last block `@end` → complete; `@next <key> [section]` last → stopped, resume there (that topic `partial` when it has fewer sections than its map entry or a section is named); neither → cut off: the last section of the last topic (from its `@section`, or legacy `@read`) is dropped, that topic is `partial`, resume = it. A mid-paste `@next` followed by more content is only a marker; a `@section` right after it continues `@next`'s topic | PROMPTS §1, §7; several replies pasted one after another |
| Import v2: **key words.** In `@fact` answers only, `*…*` spans are idea units: stored in `payload.keyWords` (in order), removed from `definition`. A definition made only of starred items joined by ", " and/or " and " is a **list** (`payload.list: true`); a list fact makes only its `fwd` card (no reverse). `*` elsewhere is left as text | PROMPTS §3 CARD RULES, §6, §7; SESSION_NOTES §D4, §D5 |
| Import v2: **[ADDED].** A trailing `[ADDED]` on a card line marks that note `generated`; a `@read` starting with `[ADDED]` (or legacy `[GENERATED]`) is a generated section; `[CHECK]` stays an alias that flags a note. **`@link <key>`** lines `question :: answer` are one-card `scenario` notes tagged `link:<key>` | PROMPTS §3, §6, §7 |
| Import v2: **starred-word check.** A `@fact` whose key words don't all appear (ignoring case) in its section's `@read` is reported in the preview as "cards that ask for words their reading doesn't say" and its note is flagged `check`; sections without a reading aren't checked | SESSION_NOTES §E FIX 1 |
| Import v2: **re-import by lectures.** An imported topic matches an existing topic of the course when their normalised `from` share a lecture (then by key, then by name); it updates that topic instead of adding a duplicate. Duplicate notes on re-import are still Phase 8.5 | PROMPTS §7 (topic merging); SESSION_NOTES §E FIX 5 |
| Import v2: **prompt.** `buildPrompt(intake)` = BASE (PROMPTS §3, verbatim) + the goal's block (§4) + "I'm giving you: …" (§2 Q1) + the optional syllabus as "What's examined:" + `Here is my material:`. The exam date only feeds the planner. `resumePrompt` = PROMPTS §5 resume text with the stored map, the done topic keys and `@next`, then BASE + GOAL. Claude is the supported chatbot; the intake shows the PDF tip | PROMPTS §2–§5 |
| Phase 8.6 engine additions (decided before 8.6): `ReviewEvent.hinted`, `ReviewEvent.verdictKind`; idea-unit grading for fact fwd typed answers; list "N of M" grading; a hinted correct never counts toward the criterion and is rated Hard for FSRS (SESSION_NOTES §J) | Prevents a Dexie migration after data exists; the current NotePayload already carries keyWords and list, so only the event and grading paths are missing |
| Import v2 SPEC-GAP 1 (step 2): **text before the first `@` line** is ignored **and** reported as one warning (the first such line), so a pasted preamble is visible in the preview but never blocks | PROMPTS §7; the spec-test-writer's report |
| Import v2 SPEC-GAP 2 (step 2): **`@link` cards** are one-card `scenario` notes tagged `link:<key>` (already in the row above); tests check only that the note exists with its question and answer | PROMPTS §3 gives no note type |
| Import v2 SPEC-GAP 3 (step 2): **an `@end` between topics** (the security fixture has one after every topic) is an early `@end`: no error, the later topics are kept. The fixture is treated as a valid paste | PROMPTS §3 says no `@end` between topics; the fixture is what users actually get back |
| Import v2 (step 2): **`from:` normalisation** happens in build and `collectMap`, not in the parser block; the parser keeps the text as written | Keeps parser output the same as the paste (PROMPTS §7) |
| Import v2 (step 4b): **no read step for a chunk with no text** (`words === 0`, e.g. a Just study / Cram reply with no `@read`); the unit's section name prefers the chunk's stored `title` over note tags | A Just study section has nothing to read; the title is now stored, so the tag guess is only the fallback |
| Default course: **a built-in sample course** (the security reply, `src/lib/content/sample-course.ts`, generated from the fixture and tested for drift) is added once on the first run when the student has no courses (`services/sample-course.ts`, called from the home page). The kv flag `sampleCourseSeeded` is set when decided, so a deleted sample never comes back. A student who already has a course keeps it and gets no sample | Gives a first-time student something to try (SESSION_NOTES K: "Try a sample course") without a payment-style push; lazy module keeps the shell small (CLAUDE.md rule 9) |
| Import v2 (step 4): **a legacy `@deck` paste without `@end`** is reported as cut, but nothing is dropped | Old pastes predate `@end`; dropping their last section would lose content the student already has (`completeness.ts`) |
| Phase 8.5: **undo the latest import, any time.** Each import commit gets an `importId` (on the topics, sections, notes, cards and images it creates) and writes `course.lastImport` (the topics it changed as they were before, and the map before). Undo tombstones what carries the ID, restores those topics and the map, and clears `lastImport`; review events stay. Only the latest import per course can be undone. The snapshot lives on the course, not in `kv`, because `course.ts` already imports `kv.ts` (a kv schema referencing `CourseMap` would be an import cycle), and so it syncs. No index changes, no Dexie bump | User's call (2026-11-14) over "undo right after only" and "undo any past import" |
| Phase 8.5: **"This card looks wrong" flags and pauses.** It sets the note's `check` (shown flagged in the card list) and suspends its cards; editing the note or un-flagging clears both. Notes flagged by the import (`[CHECK]`, starred-word gaps) are flagged but not paused | User's call (2026-11-14) over "flag only" and "pause only" |
| Phase 8.5: **duplicate notes are skipped course-wide.** A planned note is dropped when any live note of the course (any topic), or an earlier note of the same paste, has the same `noteFingerprint` (type + payload text normalised). Image notes (occlusion, diagram) are never treated as duplicates. Sections too: a planned section with the same `sectionFingerprint` (title + reading) as a live section of the matched topic is reused, not copied, and its notes point at the existing one | Re-import may route a topic differently (lectures, key, name); matching only inside the matched topic would miss those |
| Phase 8.5 step 2 SPEC-GAPs (fingerprints, regen): "punctuation at the ends" = any run of non-letter, non-digit characters at either end of a text field, after trimming; `pathChanged` compares paths exactly (order and length); `keep`/`add` follow `generateCards` order, `remove` follows stored order; every occlusion note (planned `{file}` or stored) and every diagram note fingerprints to `null` and never matches; section reuse lives in the import drafter, not in `dropDuplicateNotes` | The literal reading of the stub JSDoc; keeps both functions pure and order-stable |
| Phase 8.5 card list wording: a cloze row's prompt shows each blank as `___` and its answer lists the blanks joined by `, `; a sequence's answer joins its steps with ` → `; fact/keyterm show term and definition/meaning. `LastImportView.studiedCards` counts the import's live cards with `accuracy.n > 0` (the undo service reads no events) | Plain words a student scans quickly; the undo service only has the content store |
| **E2E viewport split** (2026-11-14): functional e2e tests run on `mobile` only; the `laptop` project runs only `@both`-tagged layout tests (`grep: /@both/` in `playwright.config.ts`). Every main screen and `/dev/ui` has a `@both` test in `tests/e2e/layout.spec.ts`; a new screen or width-dependent layout adds one | User's call: the logic is the same at every width, so running it twice only doubled e2e time; the second viewport checks design. Mobile first (rule 10) keeps the full suite on 360 px |
| Phase 8.5 prompt rule (2026-11-14): PROMPTS §3 CARD RULES gains "an answer of 3 or more items is never a plain comma list": a starred list `@fact` when the whole set must be named, a `@sequence` when ordered, otherwise one card per item. Starred list facts stay | SESSION_NOTES D4 (user's call) keeps starred lists, graded as a checklist with "name N of M" and tap-pick, so they are not hard to type; the row-8.5 problem is unstarred lists ("Storage manager components :: a, b, c, d") and list answers in other card types, which are graded as one phrase |
| Phase 8.5 review: a no-op import keeps the previous lastImport (2026-11-14): `ImportService.commit` writes `course.lastImport` only when the batch creates a record (`addsRecords`: any media, chunk, note or card, or a new topic stamped with this import). Changed existing topics alone do not count | A re-import whose every note was a duplicate still touches its matched topic; replacing `lastImport` would make undo remove nothing and lose the real import's undo ("an import can be undone") |
| Phase 8.5 review: un-pausing follows the flag (2026-11-14): `unflag` does nothing to a note that is not flagged, and saving an edit un-pauses kept cards only when the note was flagged (`check: true`). A card paused another way stays paused | "This card looks wrong" is today the only pause, but a future pause must not be undone by an unrelated edit |
| **Design reskin: theme setting** (2026-11-15): the stored `theme` values stay `system \| light \| dark \| auto-night` (no migration). `dark` is the lamp-light theme: the UI labels it "Lamp-light", auto-night and "follow system" resolve to it, and `themes/lamp.css` selects `[data-theme='dark']` | User's call: relabelling keeps saved settings and auto-night working; renaming the stored value would need a migration for no visible gain |
| **Design reskin: legacy token aliases** (2026-11-15): step 1 keeps the previous design's colour names (`--primary`, `--surface-alt`, `--border`, `--text-muted`, `--success`, `--error`, `--warning`, `--focus`, `--shadow-1`…) in `themes/legacy.css`, each pointing at its DESIGN §4 meaning (e.g. `--primary` → `--accent`, `--success` → `--correct`), plus off-scale base sizes and Yuki's old colours. Steps 2a–3 move components to the §4 names and delete `legacy.css` and the leftovers (done in step 3). Course colours are kept as they were (DESIGN doesn't define them) until the course components are rebuilt | The app keeps rendering in the new palette between checkpoints, without touching every component in the tokens step |
| **Design reskin: mode doors are shortcuts** (2026-11-15, user): the course page's Learn / Practice / Exam prep `ModeDoor`s only reach existing actions (`ui/course-map/doors.ts`): Learn → the first unit to learn, else `#plan` ("Nothing new"); Practice → today's review, else `#plan` ("Nothing due"); Exam prep → `#exam` with a date hint. Plan cards stay below under "Today" | No new features in a reskin; 8.6 gives the doors their own flows (SESSION_NOTES §C) |
| **Design reskin: navigation** (2026-11-15): BottomNav tabs are Den / Shelf / Import notes (+ Play), per DESIGN §7; Plan and Settings are no longer tabs (Plan is reached from the course page / Exam prep; 8.6 adds a settings entry). From 1024 px a `Sidebar` with the same tabs replaces the BottomNav (DESIGN §10 wins over the mockup's desktop top-bar nav); its Yuki hides where the screen already shows a big Yuki (user). Shelf links to `/#shelf` until a Shelf screen exists | DESIGN §7/§10; one nav visible at a time is guarded by a `@both` layout e2e |
| **Design reskin: Yuki states** (2026-11-15): exactly DESIGN §9's idle / happy / thinking / sleepy / celebrate. Old states map hop, sparkle, trot → happy; oops, think, worried-kind → thinking (an ear tilt, never guilt); read, sniff → idle. Props are gone; celebrate = happy + a stamped accent paw; sleepy = `#eyes` at scaleY(.15). Animation timings DESIGN doesn't give keep the previous values | DESIGN §9; rule 20 (never use Yuki to guilt) |
| **Design reskin: deferred** (2026-11-15, user): `/dev/ui` visual-regression snapshots (the repo has none) wait for 8.6. Mockup parts that need data or a new layout (reader key terms/traps, topic PawRings, desktop 3-column reader, Shelf screen, Home date stamp) wait for 8.6; listed in HANDOFF | A reskin adds no features or data |
| Phase 8.6 Q1: **idea-unit grading** (2026-11-16, user): correct only when every key word is ticked. If every tick was the app's own pre-tick (key-word match) it counts as recall (`full`); if the student ticked any word themselves it counts as `recognition` (Hard). A fact with no key words keeps MC + typed definition → term only | Reconciles BUILD_PLAN §5.1 with SESSION_NOTES §C ("self-rated never touches the algorithm"): self-ticks earn less credit |
| Phase 8.6 Q2: **Learn door** is a new topic-level route `/course/[id]/learn` (summary → per section: meet terms → read + tip → questions → look-back → mixed quiz → added section → summary), with no pretest. `/learn/[courseId]/[unitKey]` stays as Exam prep's planned learn steps | SESSION_NOTES §C, D2 (no pre-quiz); Exam prep keeps its logic |
| Phase 8.6 Q3: **Learn answers** are logged with mode `acquisition`, `credited: false` (the next-day handoff); Learn has no clock and feeds no planner minutes | Reuses the acquisition handoff; §C: no clock in Learn |
| Phase 8.6 Q4: **Practice** logs `review` events with a new mode `practice`, `credited: false`; replay skips practice events entirely (no FSRS, criterion, handoff, accuracy or pathStep). Flashcard flip is not logged | SESSION_NOTES §C: Practice never moves FSRS; history is kept for later stats |
| Phase 8.6 Q5: **matching weight** is `recognition` when matching is a card's own review; `pretest` and `hotspot` stay `none` | SESSION_NOTES D1 |
| Phase 8.6 Q6: **Meet the terms** uses the section's `keyterm` notes, otherwise its non-list `@fact` notes, at most `MEET_TERMS_MAX` (4). The example is a same-section `@scenario` whose answer is the term, else none. Fewer than 2 terms → no screen. Then one matching check | Prompt v2 has no `@keyterms` or example field (SESSION_NOTES D2) |
| Phase 8.6 Q7: **section questions**: `LEARN_SECTION_QUESTIONS` (2), or 1 when the section has ≤ 2 cards, recall formats first; the section's other cards go to the end-of-topic mixed quiz, interleaved across sections | SESSION_NOTES §C, §H (1-2 questions per section) |
| Phase 8.6 Q8: **look-back**: one card from a section ≥ `LOOKBACK_MIN_DISTANCE` (2) back in the course's Learn order, only from sections the student has already read in Learn. Favour cards whose latest answer was wrong, then least recently seen; seeded RNG; none for the first two sections | SESSION_NOTES §C, §H; user: never look back at unread material |
| Phase 8.6 Q9: **list kinds**: `listAll` (type all, recall), `listN` (type N of M, recall), `listPick` (tap N of M among other lists' items, recognition; select-all = `listPick` with N = M), `listNot` (MC, recognition). N = ceil(M × `LIST_N_SHARE` 0.5), at least 2; lists of ≤ 3 items use `listAll` only. Drag-into-bucket, fill-missing-step, which-comes-after and which-item-has-property are not part of 8.6 | SESSION_NOTES D4, J; user's scope list |
| Phase 8.6 Q10: **micro hint**: typed answers reveal the first `HINT_LETTERS` (2) letters of each word; lists and multi-word answers show the first `HINT_WORDS` (3) words; choice formats remove one wrong option. One hint per attempt, logged `hinted: true` | SESSION_NOTES J; DESIGN §7 Flashcard; mockup 05 |
| Phase 8.6 Q11: **sounds** are synthesized with Web Audio (paw tap, snow crunch, low note, stamp), with no audio files. **Music is deferred to Phase 10**: `Settings.music` (default off) is added now and its toggle stays hidden | No audio assets exist; works offline and stays tiny; user's call |
| Phase 8.6 Q12: **the study selection** is stored per course (kv `studyScope`) and every mode respects it. Exam prep plans, triages and counts readiness on in-scope cards only, which changes the planner's minutes | SESSION_NOTES J (Exam prep can be narrowed, e.g. Lectures III–V) |
| Phase 8.6 Q13: **"Added by the chatbot"** (minimal): Learn leaves `added` sections out of the normal sections and shows them last as "Added by the chatbot, check these", with keep/delete per card through `CardListService` | PROMPTS §6; SESSION_NOTES E FIX 6 |
| Phase 8.6 Q14: **reskin leftovers** in 8.6: reader key-term underlines, the tip aside, topic PawRings and counts, the desktop 3-column reader and flashcard deck panel, Home where-you-left-off and date stamp, Shelf = `/courses`, a Settings entry, the LIST CARD stamp, `/dev/ui` snapshots and `/course/[id]/exam`. EXAM TRAP is excluded until a prompt carries trap data (SESSION_NOTES §I) | Prompt v2 has no trap directive |
| Phase 8.6 Q15: **manual mode** forms cover course, topic, section and keyterm, fact (list + key words), cloze, sequence, compare, scenario and example; diagram and occlusion forms wait for Phase 6 | SESSION_NOTES §C; PROMPTS §7 |
| Phase 8.6 Q16: **Learn and Practice rounds** end after `LEARN_ROUND_CARDS` (20) answered cards with no minute limit, then offer keep going / take a break; Exam prep rounds are unchanged | SESSION_NOTES §C |
| Phase 8.6 Q17: **sample course on tap**: the sample course is added only when the student taps "Try a sample course" (kv `sampleCourseSeeded` is kept); Welcome shows whenever there are no courses. Supersedes the row "Default course" (added on the first run) | SESSION_NOTES K |
| Phase 8.6 Q18: **Practice quick quiz**: every in-scope card once, in a format rotated from its kinds (ignoring `pathStep` gating); misses come back once at the round end; summary only at the end | SESSION_NOTES §C, J |
| Phase 8.6 step 4 (user): **the path refresh** of stored list and key-word fact cards keeps card IDs and every review event. A test imports a course, logs reviews, runs the refresh and checks that IDs, events and FSRS state are unchanged | Rules 5 and 7 |
| Phase 8.6 SPEC-GAP (hints): the micro hint keeps the first 2 letters of each word and shows one `_` per hidden letter (`firewall` → `fi______`) | BUILD_PLAN §6.3, Q10 |
| Phase 8.6 SPEC-GAP (lists): in typed `listN` grading a repeated entry counts neither as valid nor as wrong; a repeated pick index counts once | SESSION_NOTES §J, Q9 |
| Phase 8.6 SPEC-GAP (quick quiz): format rotation is keyed by the card's position in the input array | Q18 |
| Phase 8.6 SPEC-GAP (Meet the terms): facts are used only when the section has no keyterm note at all, so one keyterm and some facts give fewer than 2 terms and the screen is skipped | Q6 |
| Phase 8.6 SPEC-GAP (topic flow): cards with no section go in the end-of-topic mixed quiz; cards of `added` sections are kept out of section questions and the mixed quiz | SESSION_NOTES §C, Q7, Q13 |
| Phase 8.6 SPEC-GAP (look-back): only `lastCorrect === false` is favoured (never-answered ranks with correct); `lastSeenAt` null counts as the oldest | Q8 |
| Phase 8.6 SPEC-GAP (hinted): a hinted wrong answer neither adds to nor resets the criterion count and is rated Again; "the session's first attempt" is the card's first event in that session, so hinted-correct then unhinted-correct in one session is one FSRS review rated Hard, and a hinted non-first attempt leaves FSRS untouched | BUILD_PLAN §6.2–§6.3 |
| Phase 8.6 SPEC-GAP (practice): `criterionHistory` ignores practice events too (`attempted` and `knownOnFirstTry` stay false) | Q4 |
| Phase 8.6 SPEC-GAP (tests): `checkIdeaUnit` `reveal` content is not specified, so it is not asserted; `ratingFor`'s hinted path is tested through `replay` only | — |
| Phase 8.6 step 3: a hinted answer that is the session's first rated event opens the session (`isRated`: credited first attempt, weight not `none`) and gets its FSRS review, but `isCounting` excludes it, so it never steps the criterion, never tallies a study day and never makes a card known on first try. Replay and `criterionHistory` skip practice-mode reviews before anything else | Phase 8.6 SPEC-GAP (hinted, practice); one FSRS review per session stays the rule |
| Phase 8.6 step 3: matching's `recognition` weight is a per-kind override (`WEIGHT_OF_KIND`); it stays in the warm-up group. Older tests that used `matching` as their example of a none-weight kind (`replay-caches`, `exercise-kinds`) now use `hotspot`, which keeps each test's intent | Q5 changed the rule those tests encoded; not a loosened test |
| Phase 8.6 Q19: **path refresh** (user): stored cards move onto the 8.6 paths once (`refreshCardPaths`, kv `cardPathsVersion` < `CARD_PATHS_VERSION`): only kept cards' `path` changes (matched by variant), no card is added or removed, events are untouched, changed cards are replayed. A test proves card IDs, events and FSRS state are unchanged | CLAUDE.md rules 5, 7 |
| Phase 8.6 step 4: a fact with key words (not a list) gets the `fwd` path `mc → ideaUnit` (the idea unit replaces typing the definition verbatim); its `rev` card stays `mc → cloze` | Q1; typing a whole definition exactly is not a fair recall check |
| Phase 8.6 step 4: `listPick` shows **every** item of the list plus up to M − N items of other lists (at least 1); the student taps N of the items and no outsider. `listNot` shows `MC_OPTIONS − 1` seeded items plus one outsider. Outsiders are other list facts' items (same topic first), never equal to an item after normalising | Q9; the spec test requires each item to appear exactly once |
| Phase 8.6 step 4: the list micro hint never shows every word of the list (at most total words − 1); `checkIdeaUnit` reveals the definition and logs the normalised typed text as `chosen`; typed list grading uses exact then the closest fuzzy item, ambiguous (two items as close) = wrong | Q10; a hint that names the whole answer is no hint |
| Phase 8.6 SPEC-GAP (quick quiz skips warm-up kinds): the quick quiz rotates only through a card's path kinds that are not self-rated, not warm-up (`matching`, `hotspot`, `pretest`) and not `none`-weight. Matching is `recognition` since Q5 but needs several cards at once, so it is never one card's quiz format | Q5, Q18; `practice.test.ts` "skips none-weight kinds" |
| Phase 8.6 step 5: **count rounds** (Learn, Practice): `SessionSnapshot.roundBy = 'count'` (absent = `clock`, so stored sessions still parse). A count round holds up to `LEARN_ROUND_CARDS` cards in play and ends when they are all done or after `LEARN_ROUND_CARDS` answers, never by minutes and not by `ROUND_MAX_ANSWERS`. Exam prep rounds are unchanged. Section questions and the mixed quiz run as their own sessions, so most Learn rounds end "all done" | Q16; DATA_MODEL §3.7 |
| Phase 8.6 step 6: **verdict kind on events**: a typed answer accepted through a typo match (`verdict.typo`) is logged `verdictKind: 'fuzzy'`; idea-unit and list verdicts log their own kind; an exact match logs none. The event weight is `verdict.weight ?? weightOf(kind)` (an idea unit with self-ticks is `recognition`) | DATA_MODEL §3.6; Q1 |
| Phase 8.6 step 6: **Practice queue weight** (`engine/practice.ts queueWeight(mode, weight)`): in Practice a `recognition` correct counts as `full` inside the session queue, because the queue needs a full-weight correct last and an MC-only quick quiz would never end. Events keep the real weight; replay skips practice anyway | Q4, Q18; `tests/unit/engine/practice-queue.test.ts` |
| Phase 8.6 step 6: **quick-quiz misses** (Q18 as built): the queue serves "misses back once at round end": a missed card goes to redo-till-right, comes back after `ERROR_LAG`, and one correct finishes it (`required` 1). `quizSummary` lists the misses at the end; there is no separate retry pass | Q18; `practice-service.test.ts` "the summary lists a missed card, which came back" |
| Phase 8.6 step 6: **Learn details**: the Meet-the-terms check is one session card (the first term note's first card) forced to `matching`; Learn steps use `ACQ_STEP_REQUIRED` (1) per card; under a scope, Learn order and look-back distance count in-scope sections only; look-back rng = `rngFor(chunkId, 'lookback:<event count>', 0)`. "Read in Learn" (Q8) is derived, not stored: a section counts as read once any of its cards has a review event with mode `acquisition` (so Exam prep learn steps count too; both are Learn reading) | Q6, Q8, Q12; no new stored field |
| Phase 8.6: `ideaUnit` and the list kinds are **not in `TYPED_KINDS`**, so a miss doesn't switch them to first-letter mode; they have their own micro hint (Q10) | Review nit; first letters of a whole definition or list give the answer away |
| Phase 8.6 step 7: **visual snapshots** (`tests/e2e/visual.spec.ts`, one `toHaveScreenshot` per `/dev/ui` section, mobile). Baselines are per OS: win32 committed; CI uses `updateSnapshots: 'missing'` so Linux baselines are written on the runner. Supersedes the Phase 5 row (CI `ignoreSnapshots`) | Font rendering differs by OS |
| Phase 8.6 step 9: **the Practice door** always opens `/course/[id]/practice` (hint = in-scope card count, never the has-work dot); today's review lives in Exam prep. `doors.ts` `DoorAction` `review` is gone | SESSION_NOTES §C: Practice is free practice, not the plan |
| Phase 8.6 step 10: **Home and Shelf**: the per-course plan cards (minutes, readiness, Start review, delete) moved from Home to the Shelf `/courses` ("Open course"). Home shows the date stamp, "Where you left off" + Continue, a gentle suggestion and compact shelf rows ("N topics · N of M read"). "Where you left off" is derived from the latest review event: mode `acquisition` → Learn topic, `practice` → Practice, others → Exam prep (`home-service.ts leftOffMode`). The suggestion is the course with the most due cards; "Not tonight" hides it for this visit only (not stored); none when today's minutes are used up | DESIGN §10 Home mockup; no new stored field |
| Phase 8.6 step 10: **Settings screen** `/settings` saves each change at once. Theme is a Select ("Follow the system", "Light (cabin)", "Lamp-light (dark)", "Lamp-light near bedtime") because four labels don't fit a Segmented at 360 px; spelling is "Type them" / "Word bank". `Settings.sounds` defaults on (like `haptics`); `sounds` and `music` use zod `.default()` so older settings parse | Rule 10 (360 px); DESIGN §10 |
| Phase 8.6 step 10: **Q17 as built**: `addSampleCourse()` adds the sample whenever there are no courses (a deleted sample can be added again from Welcome) and returns its id (Welcome opens the course page); `sampleCourseSeeded` is a record only | Q17; DATA_MODEL kv row |
| Phase 8.6 step 11: **sounds**: the stamp needs a status change, so `StudyAnswer.becameReady` is true when a card's replayed status became exam-ready or secure. Sounds play on first attempts only (where Yuki reacts); the paw tap is a flashcard rating in Practice. `soundAllowed` screens: `session` and `practice`, never the reader | Q11; DESIGN §8 (quiet reading) |
| Phase 8.6 step 11: **Manual mode** as built: `/course/new` (course + first topic) → `/course/[id]/add?topic=` (place picker: topic/section, new topic, new section with optional reading; note form over `MANUAL_TYPES` using `blankFields` from `note-edit.ts`). A fact has key-word tick chips (neighbouring ticks merge into one phrase, edge punctuation stays outside) or "It's a list" (one item per line → list fact). Manual topics/sections have no `importId`, placement `unread`, priority `normal`; chunks `source: 'notes'`. `createEmptyCourse` (`course-new.ts`) is shared with ImportService | Q15; PROMPTS §7 |
| Phase 8.6 step 4: `ensureCardPaths()` runs from Home's `refresh()` only; a study route opened before Home keeps the old (still valid) paths until the next Home visit | Old paths stay valid cards; one run per version |
| Phase 6 scope (2026-11-20, user): **text-first editing, manual boxes, PDF spike first.** Order: PDF spike (go/no-go) → data + interface → spec tests → engine → images (EXIF, size, quota, persistent storage) → import/zip/prompt → services → components → screens → PDF import (only on a go) → optional OCR (decided after the PDF step) → verify → review → handoff. Supersedes §7.1's OCR-in-the-editor and §7.2's Svelte Flow editor + ELK worker | User's call: phone-first editing, small shell, fewest heavy libraries |
| Phase 6 Q1–Q2: **PDF spike** on a real Database 2 lecture PDF (B-tree / B+ tree slides) at `tests/fixtures/spike/slides.pdf`, which is git-ignored and never committed or pushed (lecturer's slides). Go if ≥ 80% of visible diagram labels come out with a usable position, the lazy chunk + worker is ≤ ~1.5 MB raw and a page renders ≤ 1.5 s at 4× CPU throttling. The report gives hit rates separately for diagram/SmartArt text and plain slide text; diagram text exported as outlines (shapes, not text) makes the PDF route a no-go for diagrams | SESSION_NOTES §F stays open; positions from the PDF's own text could replace OCR |
| Phase 6 Q3: **occlusion path** `occlusionBank → occlusionDrag → occlusionType`. Drag always shows every box covered (even in hide-one mode); with one box it falls back to type. Bank options come only from the same image's boxes; fewer boxes give fewer options, below `OCCLUSION_BANK_MIN_OPTIONS` (2) it falls back to type. No stored occlusion card exists (import made `boxes: []`), so no path refresh | BUILD_PLAN §7.1 lists drag as an answer type; recall last at full weight |
| Phase 6 Q4: **own diagram layout** (`engine/diagram-layout.ts`: pure, deterministic, longest-path layers + barycentric ordering; stacks vertical), no elkjs and no worker. Tested on three real diagrams (the OSI stack, the Database 2 sample's query-plan flow, a small state machine). Above a size cap the figure shows "too big to draw, edit as text". ELK stays the documented fallback if real diagrams look bad | Rule 2 (deterministic, testable), rule 9 (small shell) |
| Phase 6 Q5: **no Svelte Flow in Phase 6.** The diagram editor is text (the import arrow grammar) + a live read-only drawing + a rename list that keeps node IDs; rebuild answers connect by tapping source then target. A drag canvas is a later option | Svelte 5 + touch use unverified (§14 row); every drag needs a tap alternative at 360 px anyway |
| Phase 6 Q6–Q7: `IMAGE_MAX_PX` = 2000. Images may be stored as JPEG where the browser can't write WebP (Safari/iPhone): `media.mime` is `image/webp` or `image/jpeg` | Legible labels when zoomed; classmates on iPhones |
| Phase 6 Q8: **rebuild** is graded on from→to connections only (arrow labels are edgeCloze's job). No peel-off cards this phase: a wrong rebuild shows missing/extra arrows and redo-till-right repeats it. Peel-off of wrong links (CONCEPT §12) is a later option | User's scope; existing queue |
| Phase 6 Q9: **image file names** match ignoring case, spaces, underscores, hyphens and the extension (`Slide 12.PNG` = `slide_12.jpg`); two files in one zip with the same key are an error naming both. The preview sums up missing images as "N images not found"; unreferenced files are not saved | User's scope |
| Phase 6 Q10–Q13: sequences as stack diagrams (SESSION_NOTES D6) are out of scope (sequences keep the arrange exercise). A re-imported diagram with the same name but different arrows is imported as a new note and listed as "changed diagram: kept both"; an identical one, or an occlusion image already in the course (by source hash), is skipped with its boxes untouched. Hide one/all is per image (default hide one), set in the occlusion editor. OCR is decided after the PDF step | User's answers 2026-11-20 |
| Phase 6 known limit (open for a later phase): **trees, ER diagrams and tables** don't fit stack/flow; for now they are studied with image occlusion (e.g. hide the keys in a B-tree) | Two diagram shapes only (CONCEPT §13) |
| Phase 6 data for Phase 9: images are blobs in IndexedDB (`media`, never base64 in JSON or localStorage) with `hash` (stored blob) and `sourceHash` (original bytes); Phase 9 export must carry the blobs and restore by `sourceHash` | Backup completeness |
| Phase 6 step 1 result (2026-11-20, user): **PDF route no-go.** pdf.js 4.10.38 on a real lecture PDF: labels of diagrams drawn in PowerPoint 88/88 (100%), labels inside pasted pictures 0/89 (the figures are raster images, not outlines), plain slide text 27/27; 1.7 MB raw / 491 KB gzipped; 1.1–1.3 s per page at 4× CPU throttle. 50% < the 80% bar, so pdf.js is removed and PDF import is dropped from Phase 6. Slide images come from upload, paste, camera or a zip. Report: `docs/spikes/PDF_SPIKE.md` | Decisions row "Phase 6 Q1–Q2" |
| Phase 6 after the PDF spike (user): **image encoding never blocks the main thread** (a 2000 px WebP encode took 1–3.6 s per page at 4× throttle): encode in a Web Worker, else show progress. **New step 10 = OCR spike** (tesseract.js on the six picture pages; no UI). Bar: ≥ 70% of labels with usable positions, merged digits handled, total download ≤ ~6 MB, ≤ 8 s per page throttled, offline after first use. OCR box suggestions are built only on a go | The failed figures are printed textbook pictures, which OCR handles; size and speed bound the cost |
| Phase 6 step 2: **Dexie version 3** adds the `media.sourceHash` index (§3.1, DATA_MODEL §3.8). Two tests that pinned the old schema were updated with it, keeping their intent: `log-repo.test.ts` "createDb indexes" (now `media: 'id, hash, sourceHash'`) and `migration-v2.test.ts` "keeps every old record valid" (the database now opens at version 3, after the v2 upgrade ran) | Rule 15: the schema changed by design, not a loosened test |
| Phase 6 step 3 SPEC-GAPs (import): `imageKey` strips only the **final** extension (`slide.12.png` = `slide.12.jpg` ≠ `slide12.png`); a name with no extension keys as its base name (`slide_12` = `Slide 12.png`); only **images** count for a key collision in one zip (a `.pdf` sharing a key is ignored) | Filename matching (Q9) |
| Phase 6 step 3 SPEC-GAPs (place/edit): a drop inside a box other than the asked one reports that box as `chosen` (outside every box: none); `renameNode` stores the label trimmed and allows a case-only rename of its own label; `placeLabel` taking the last unplaced label may leave `[]` or drop the field; `resizeBox` past the image edge only has to stay inside [0, 1] (whether the top-left corner holds is not pinned); a box with an empty or whitespace-only label makes **no card** until named | Occlusion editor, grading |
| Phase 6 step 3 SPEC-GAPs (layout/figures): layers are `DIAGRAM_GAP.y` apart edge to edge (bottom of one layer to top of the next), all layers share one centre axis; a pure cycle puts the first node in `nodes` order on layer 0 and backward arrows leave from the source's side; `DiagramFigure.title` = the diagram's `name`; `edges[].label` is `null` for the asked arrow and for an unlabelled one | Diagram layout (Q4) |
| Phase 6 step 3: two older tests pin pre-Phase-6 behaviour and are updated in step 4 with the implementation, keeping their intent: `cardgen.test.ts` "gives occlusion a card per box" (path becomes `occlusionBank → occlusionDrag → occlusionType`, Q3) and `exercise-edges.test.ts` "diagram kind falls back until Phase 6" (only `hotspot` and `redraw` remain). The 9 new spec-test files are committed **with** the step-4 implementation (pre-commit runs `vitest --changed`, which includes untracked tests) | Test workflow |
| Phase 6 step 4 (as built): diagram nodes match by `nodeKey` = `normalizeAnswer` with spaces removed ("Data base" = "database"; the spec test asks for it), in `mergeDiagram` and `renameNode`; a kept node takes the text's spelling. Layering lives in `engine/diagram-layering.ts` (DFS cycle-breaking from sources in `nodes` order, longest path, barycentre sweeps); a stack's rows are `DIAGRAM_STACK_GAP` (8) apart; backward and self arrows route up a lane right of both boxes and the layout width grows to hold it. A box with an empty label has no card (cardgen filters it). `readImportZip` refuses two images with one `imageKey`, naming both. `hotspot`/`redraw` fall back to `flip` | Diagrams (Q4, Q5, Q9) |
| Phase 6 step 6 (as built): `fileKey` is gone; `imageKey` matches every image reference (import plan, drafter, preview). `@occlusion <file>` takes `box: <label>` lines (trimmed, repeats dropped; any other line under it is a line error, the block is kept) → `payload.unplaced`, still `boxes: []` and no cards. `buildPlan` returns `missingImages` (each file once, in order) and the preview shows "N images not found: …". Re-import: `noteFingerprint` covers diagrams (structure by labels: a stack's layers and roles in order, a flow's nodes and arrows in any order; name, IDs and source image ignored) and occlusion notes (their image through `ImageIdentity`: stored media by `sourceHash`, then `hash`, as the drafter does); a diagram with the same kind + name but another structure is kept and listed as `changedDiagrams`. A skipped occlusion note's image is not saved again | Decisions "Phase 6 Q9", "Phase 6 Q10–Q13" |
| Phase 6 step 6: an image the chatbot can't place goes under `@missing` as `image <file name>: not placed` (it shows in the "Couldn't read" box), not as a stray `[CHECK]` line, which the parser would only report as an unrecognised line. BASE prompt (PROMPTS §3) gains the `@diagram stack/flow`, `source:`, `@occlusion` + `box:` lines and a "DIAGRAMS AND IMAGES" section; the intake screen shows `IMAGES_TIP` (PROMPTS §2) on attaching and zipping pictures | Decisions row "Phase 5 … prompt's gaps" |
| Phase 6 step 6: three older tests pinned the pre-Q10 rule "image notes are never duplicates" and were updated with the rule, keeping their intent: `duplicates.test.ts` (null fingerprint now only for an unidentified image; the "never drops" test now keeps unidentified images; empty result gains `changed: []`) and `import-service.test.ts` "reuses a stored image … under another name" (the second import names the copy as a diagram `source:`, since a second occlusion note on the same image is now skipped). `build.test.ts` "fileKey" was removed with the function (`imageKey` is covered by `zip-imagekey.test.ts`) | Rule 15: the spec changed by design |
| Phase 6 step 7 (as built): the regenerate-and-write logic of `CardListService.editNote` moved to `services/note-regen.ts` `NoteRegenWriter.save(note, content, {area, allowNoCards?})` (same rules: IDs by variant, tombstones, replay of changed paths, clears the flag; a failed write now returns `saveErrorMessage` instead of throwing), plus `draftNewNote` for hand-made notes. `OcclusionService` (`load`, `save(noteId, {boxes, unplaced, hide, title})`, `create(topicId, chunkId, {name, blob})`) and `DiagramService` (`load` → text via `formatDiagram`, `preview(kind, text)` with throwaway IDs + layout, `saveText`, `rename`, `create(topicId, chunkId, {kind, name, text})`; errors `{message, lines}`) live in `services/figure-wiring.ts`, which also re-exports the pure box helpers (`addBox`, `placeLabel`, `moveBox`, `resizeBox`, `removeBox`, `clampBox`) and `newFigureId` for the editor UI. An image note with no named box saves with no cards (`allowNoCards`), unlike other notes; stored defaults are left out (hide one, file-name title, empty `unplaced`). `create` takes the topic (its course follows), like `ManualContentService.addNote`. `StudyService.media(id)` gives a figure's or "Show original"'s blob (its repos gain `media`); `CardListService.editorHref` gives `/course/<id>/image/<noteId>` or `/diagram/<noteId>`, else null | WIP step 7 |
| Phase 6 step 8 (as built): figure components in `ui/figures/` (`OcclusionFigure`, `DiagramFigure`, `FigureView`, `ShowOriginal`, `OcclusionEditor` + `OcclusionBoxControls`, `DiagramTextEditor`) and `exercises/{Place,Connect}Exercise.svelte`. Occlusion boxes are HTML elements placed by percentage over the `<img>` (buttons when tappable), not SVG rects: the same scaling as a `viewBox 0 0 1 1` overlay, but real buttons with names for screen readers and keyboards. Diagram nodes are SVG, with transparent buttons over them when tappable. `Exercise.svelte` takes an optional `media` loader (the study page passes `StudyService.media`), draws `spec.figure` above type/choose/order answers (with the answer written into the asked part once checked), and shows "Show original" after checking a diagram that has `sourceMediaId`. Connect draws the student's arrows as straight lines between boxes; arrows are removed from a chip list under the drawing (no tapping on lines). The UI may not import the engine, so `services/figure-edit.ts` re-exports the pure box helpers and figure types and holds `previewDiagram` (what `DiagramService.preview` now calls); `figure-wiring.ts` re-exports from it. Editors keep changes in a bindable `edit`/`text`; the step-9 routes save | WIP step 8 |
| Phase 6 step 9 (as built): editor screens `/course/<id>/image/<noteId>` and `/course/<id>/diagram/<noteId>` load `figure-wiring.ts` lazily, save with an explicit Save button (a "Saved: N cards." line; errors as an alert line; unreadable diagram lines stay listed under the text box), and lead back to the card list at that note. Manual mode keeps `MANUAL_TYPES` as the text types and adds `MANUAL_FIGURE_TYPES` ("Image (hide parts)", "Diagram") to the same picker; picking one swaps the text form for `FigureNoteForm` (image: choose / take a photo / paste a screenshot, named `pasted.<ext>`; diagram: name, Layers/Arrows, live text editor) and, once made, opens the note's editor (boxes are drawn there, so an image note starts with no cards). The card list's image and diagram rows get "Edit in editor" in place of the old note. `ImportSummary.toPlace` (present only when non-empty) lists imported image notes with `box:` labels still unplaced (name = title, else file name); the done screen links each as "Place N labels · name". E2e reaches every figure kind through a dev-only harness, `/dev/session?figures=<courseId>` (`figureKindPlan`: the first three box cards forced to bank, place, type; diagram cards on their own one-step paths) | WIP step 9 |
| Phase 6 step 10 result (2026-11-23, user): **OCR no-go.** tesseract.js 7.0.0 (self-hosted worker/core/`best_int` English data) on the six pasted-picture slides: best 29/89 labels (33%, PSM 11, fuzzy match; table borders read as characters, subscripted symbols missed), ≈ 4.3 MB gzipped, 2–6 s per page on desktop (phone est. 8–23 s; CDP CPU throttling does not reach the Web Worker), offline OK once runtime-cached. Fails the 70% and 8 s bars, so tesseract.js is removed and step 11 (OCR box suggestions) is dropped. Labels on pasted pictures are placed by hand (tap-to-place from the `box:` list). BUILD_PLAN §7.1 / rule 9 mentions of tesseract.js are updated in the step-14 doc pass. Report: `docs/spikes/OCR_SPIKE.md`; script in git history at dd03ba6 | Decisions row "Phase 6 step 1 result"; WIP step 10 bar |
| Phase 6 step 12 (2026-11-24): **no runtime caching, everything stays precached.** With pdf.js and tesseract.js both dropped, no lazy chunk is heavy (largest 35 KB gzipped; whole client 1.4 MB raw), and the image/diagram editors must work offline, so `vite.config.ts` keeps one `globPatterns` with no `globIgnores` and no `runtimeCaching`. `bundle-check`'s heavy list gains `pdfjs-dist` (markers `pdfjs-dist`, `pdf.worker`) so neither spike library can slip back into the shell unnoticed; `tesseract.js` was already on it. Shell 96.7 KB | WIP step 12 (runtime caching for heavy chunks) |
| Phase 6 step 13 review (2026-11-24): verdict CHANGES REQUIRED, no blockers. **Fixed:** `encodeImage` catches canvas throws (RangeError/out of memory → `NOT_AN_IMAGE`; always closes the bitmap) and returns `CANNOT_ENCODE` instead of a blank image when there is no 2D context; the encode worker always replies (`.catch`), so `WebImageEncoder` can no longer wait forever; `import-service.ts`/`study-service.ts` back under 300 lines (`summarize` → `import-preview-parts.ts`, `StudyServiceDeps` → `study-deps.ts`, re-exported); repeated stack layers are found by `nodeKey` ("Cache"/"cache" no longer merge into one layer), in import and the editor; `mergeDiagram` keeps `layout` only for surviving nodes. **Accepted as is:** (1) no per-request worker timeout: with the worker always replying, only a crash leaves a request open, and that fires `error` → `failAll`; (2) pre-Phase-6 occlusion cards on path `[bank, type]`: none exist (import made `boxes: []`; test "no stored occlusion card"); (3) clearing a box label tombstones its card and naming it again makes a new card (history restarts) — consistent with "an unlabelled box makes no card"; revisit if users complain | Reviewer (Sonnet), Phase 6 |
| Phase 6 step 14 doc pass (2026-11-24): §7 rewritten "as built" (manual boxes, per-image hide mode, own layout, text editor, no PDF/OCR import); §1 stack, §2 structure, §4 `@occlusion` row, §8 service worker, §11 bundle guard, §13 (`IMAGE_MAX_PX` 2000; `OCR_MIN_CONFIDENCE` removed from the table and from `defaults.ts`, it had no use) and §14 updated; CONCEPT §11 table and §13 updated to match; CLAUDE.md rule 9 no longer names tesseract.js/elkjs/Svelte Flow as in use; DESIGN §7 gains the figure components. Phase status: 6 Done, 9 Next | WIP "Where the docs disagree" 1–9 |
| Pre-review step (2026-11-24), user's call: **Android install + offline IS in Phase 10's done-when** (the older "future item" row is marked superseded); hosting and deploy are **GitHub Pages** (`.github/workflows/pages.yml`, every push to `main`), not Cloudflare (§1, §10 row 10, §11 deploy row). | Docs now match the deploy that exists |
| Pre-review step (2026-11-24): **e2e runs on one worker in `npm run verify` (locally and on CI)** via `E2E_VERIFY=1` (`playwright.config.ts`); ad-hoc runs keep two. Verify's run writes `test-results/e2e-verify.json`; ad-hoc runs write `e2e.json`, which `summary.md` lists apart as "Latest partial run". CI job timeout 35 min. | Load timeouts on the slow laptop stop failing verify, and a later partial run can no longer overwrite verify's e2e counts |
| Pre-review step (2026-11-24): **Occlusion relabel keeps the card.** Clearing a box label still tombstones its card (an unnamed box makes no card), but naming the box again revives that card (same ID, `planCardRegen` → `revive`, `ContentRepo.draftRestore`, then replayed), so history carries on. Only occlusion variants (`box:<boxId>`) revive; positional variants (cloze `c2`, …) still get a new card. `CardRepo.listByNoteWithDeleted` feeds `NoteRegenWriter`. Replaces the Phase 6 review's accepted nit. | Box IDs are stable identities; positional variants may mean new content |
| Pre-review step (2026-11-24): **`/dev/seed`** (dev and test builds only: `+page.ts` 404s unless `__DEV_ROUTES__`, the page imports `services/dev-seed.ts` only inside an `if (__DEV_ROUTES__)`, so the deploy build keeps just the page's labels). "Rich" = 6 courses from `tests/golden/import/{figures,full,malformed}.txt` + `SAMPLE_COURSE_TEXT` through the real import, generated PNGs for every named picture, exams +1/+3/+6/+14/+21 days and one long-term, then `DEV_SEED_HISTORY_DAYS` days of synthetic `longterm` answers (`syntheticAnswers`, seed `DEV_SEED_RNG_SEED`) and `rebuildAll`. "Shelf stress" = 50 two-card courses, odd/long titles (≤ 120), exams from −2 to +60 days or none. "Wipe" deletes the Dexie DB and local/session storage. Plan is pure (`dev-seed-plan.ts`, unit tested); e2e `seed.spec.ts`. | Lets a reviewer load realistic data in `npm run preview` without touching the live site (data is per origin) |
| Pre-review step (2026-11-24): `diagram-text.test.ts` stack round-trip property drew `["a","A"]` (fast-check seed 1902702720). Since "Phase 6 step 13 review", stack layers repeat by `nodeKey` (case-insensitive), so the generator now makes names distinct by `nodeKey` (`uniqueArray` `selector`). The parser was right; the test predated the decision | Test aligned with the recorded spec, not loosened |
| UX fix: figures in Learn and Practice (2026-11-24): **root cause** `isStudyable()` (`services/study-course.ts`) still left out diagram and occlusion notes ("can be studied before Phase 6"), so figure cards never reached Exam prep, Learn or Practice. Now every note type is studyable. Learn: new engine step `figures` (`topicFlow`): the topic's figure cards (`LearnCard.figure`) after its sections, before `mixedQuiz`, in no other step; a topic with no sections gets it alone. Practice: the deck's flip card of a figure card carries its own figure exercise's picture and question (`SelfRateSpec.figure`, shown above the card via `FlashcardDeck`'s `above` snippet); the quiz uses the figure kinds. `flipAnswer` gives whole-diagram cards a back (stack `layers` = layers in order, flow `rebuild` = "A → B" lines; the old test expecting null was updated). Learn door counts figures ("N diagrams and pictures", has-work while any is unseen). | Phase 6 built the figure exercises but the pre-Phase-6 filter was never lifted |
| UX fix: one plan verdict (2026-11-24). **Root causes** of "~6 min" / "8 min short" / "1 new cards wait" / Home "about 2 h short (68 min) … cut 0 pieces": (1) Home showed the planner's shortfall **before** cuts and counted only removed items as "pieces", so it said "short … 0 pieces" when lowering the bar already made it fit; (2) Home rounded hours up (`Math.ceil(68/60)` = 2 h); (3) Exam prep showed a different engine's verdict (cram's per-day overload after its own cuts) with "To fit your time" even when the cuts did not make it fit; (4) cram's days got only an even part of each day's free minutes (`shareOf` divides free time by the courses sharing it), so a heavy final-pass evening read as short while the planner had ample slack. **Fix:** `planDays` adds `afterCuts` (the demand check on the work after cuts); `PlannerService.fitOf`/`courseShares` give one `PlanFitView` (fits, fitsAfterCuts, shortfall after cuts, degradations, cutCount) that Home's note and Exam prep's banner both render through `ui/plan/fit-text.ts` (fits → "Nothing is cut"; fits after cuts → the cuts, no shortfall; still short → minutes left and the same cuts). Cram gets its share plus **all** of that day's free minutes (`courseShares().cramShare`); long-term new/day keeps the even split. Cram's per-day rule (§6.7) stays: its deferred cards show in the plan disclosure with plurals. Durations everywhere via `util/duration.ts` ("1 h 8 min"). Tests: planner `afterCuts` fits / exactly fits / fits after cuts / far too little; `fit-text.test.ts`; planner-service: Home's shortfall `toStrictEqual` Exam prep's `fit`. | One verdict, one wording, numbers that agree |
| UX fix: delete from the course page (2026-11-24): the Shelf cards no longer carry a "Delete <course>" ×. Delete is a ghost "Delete this course…" at the end of the course page (`routes/course/[courseId]/DeleteCourse.svelte`), which opens the existing `Sheet` titled "Delete <course>?" naming its topics, card count and study history; "Keep the course" first, "Delete <course>" (danger) second; then back to the Shelf. Still `courseService.trash` (tombstones). e2e `course-delete.spec.ts`. | One tap could delete a course from the shelf |
| UX fix: import course picker (2026-11-24): the import screen's course `Select` starts on a first option "New course" (value '') instead of the first course in the database. From a course's pages (`/course/[id]`, its Exam prep, the empty card list) the Import tab and links open `/import?course=<id>` (`bottomNavHrefs(courseId)`, `importHref`), which picks that course. Courses are listed most recently used first: the later of `course.updatedAt` and the last session it was in (`SessionRepo.lastStartedByCourse`, `services/course-order.ts recentFirst`, `coursesRecentFirst` in import-wiring); ties by name. | Imports went into whichever course happened to be first |
| UX fix: reader key terms (2026-11-24). **Root causes:** (1) the reader's terms were only the `term` of a section's keyterm/fact notes; in chatbot replies these are labels ("Three CIA goals", "Four risk treatment options") that never occur in the reading, and sections with only cloze/sequence/scenario notes had no terms at all, so nothing was underlined; (2) the desktop reader never got its columns: the Learn `Screen` was not `wide` (content capped at 560 px) while the Reader's columns start at a 900 px container, and a 1024 px window minus the sidebar leaves ~730 px anyway. **Fix:** `sectionTerms` (`services/learn-material.ts`): keyterm and fact terms with a leading "In <subject>, " removed, a fact's starred `keyWords`, and cloze answers, each once ignoring case; `markSection` already underlines first appearances case-insensitively on word boundaries. Learn's `Screen` is `wide` on read steps; the Reader shows text + key terms/tip from a 700 px container and adds the outline from 900 px. Tests `reader-terms.test.ts`. | Underlines and the terms panel now come from the words the reading actually uses |
| UX fix: small ones (2026-11-24): Exam prep's section heading is "Your exam" (the date field keeps the "Exam date" label, so it is no longer said twice). Yuki's sleepy "zz" are drawn as paths in the same `#zz` group (no SVG `<text>` for screen readers to voice) and the whole Yuki wrapper is `aria-hidden`. Mode doors get an `aria-label`: "Learn: 3 sections to read (work waiting)", disabled "Play: Coming soon · Phase 11" (no trailing ", has work" text). *(The disabled Play door is superseded by "UX pass Q11": hidden until Phase 11.)* The Play door's stamp wraps inside the arch: the door's wrap rule now outranks Stamp's own `nowrap` (it lost by load order before); layout.spec checks the stamp stays inside the door. | Review findings |
| UX pass plan (2026-11-24, user): the UX/UI fix pass follows `docs/UX_FIX_PASS.md` (user-approved; its values are the spec, and a value that fails contrast or doesn't fit is asked about, never invented). Part A is merged into `DESIGN.md` first, which stays the single source for the look. Order: DESIGN merge + breakpoint tokens → key-terms bug → tokens and components in `/dev/ui` → screens in groups → verify, review, handoff. Plan and agent briefs in `docs/WIP.md` while it runs | UX_FIX_PASS.md |
| UX pass Q1 (user): **breakpoint tokens as custom media.** `@custom-media --tablet (min-width: 768px)`, `--desktop` 1024, `--wide` 1280 in `design/tokens/breakpoints.css`, injected into every stylesheet at build time by `postcss-custom-media` + `@csstools/postcss-global-data` (dev-only, nothing at runtime). A guard test fails on any px width literal in `@media` outside that file. Fallback if component styles can't be reached: one `breakpoints.ts` source and the guard test allowing only those three values | CSS can't read `var()` in a media query |
| UX pass Q2 (user): Literata 400 vs 450 is compared with the variable font (`@fontsource-variable/literata`, latin, wght) on screenshots in both themes at 1366 and 390. **The user picks**; no font file is replaced before that. 450 wins → the variable file replaces the static Literata weights; 400 wins → the package is removed | A3 asks to choose by eye |
| UX pass Q3 (user): **course colours become the 8 book colours** (A6: oxblood, pine, night, plum, teal, slate, brass, blush). A Dexie upgrade remaps stored values by hue: lavender→plum, peach→blush, sage→pine, sky→slate, rose→oxblood, butter→brass; an unknown or missing value gets the first A6 colour not used by another course (then cycling). Nothing else on the course record changes. A migration test covers every old value, unknown and missing values, and the untouched fields, because students have courses on the live site. New courses take the first A6 colour not on the shelf, then cycle | Book colours replace the pastel set |
| UX pass Q4 (user): book covers use the same hex in both themes; dark covers get the 1 px lamp line in lamp-light, light covers (brass, blush) the ink border on paper | A4, A6 |
| UX pass Q5 (user): Courier Prime caps survive only as one eyebrow per card or section: Stamps and the mode door labels count as that eyebrow. StatusBadge, PhaseLabel, PawTrail meta, the TopBar breadcrumb, step labels and counters move to Literata sentence case, at least 13 px | A3 |
| UX pass Q6 (user): Shelf folders and "My order" are one kv entry `shelf` (`{folders: [{id, name, courseIds}], order: [courseId]}`), device-local until the Phase 9 export carries it; colour stays on the course record. No Dexie migration for folders. **Phase 9 export must include folders, colours and My order** | Part C: prefer kv, no migration |
| UX pass Q7 (user): **re-import asks, never merges silently.** A new topic whose `from:` overlaps one old topic offers "Update <topic>" (preselected) or "Keep as a new topic"; overlapping several old topics, nothing is preselected and Add waits for a pick (one of them, or a new topic). "Update" adds new sections and notes to that topic; identical notes stay as they are (card IDs and history kept); a changed note comes in as a new note (import never replaces an old note in this pass) | PROMPTS.md "Topic merging on re-import"; Part D |
| UX pass Q8 (user): lecture numbers in `from:` compare by value, Arabic or Roman (1–50), so "Lecture 1" matches "Lecture I". Stored `from` values don't change | Part D |
| UX pass Q9 (user): the first-run walkthrough is a non-modal Yuki card on Home and the course page with 4 steps (import or sample, pick what to study, set an exam date, first session), Next and Skip; a step also completes when the student does it; kv `walkthrough` remembers it; Settings can replay it | B2, B11 |
| UX pass Q10 (user): a reader section's key terms come only from that section's notes whose topic is the section's topic; a section with none uses its topic's terms, never the course's. Courses imported before the import fix keep this read-time guard and are fully fixed by re-importing them | Part E |
| UX pass Q11 (user): the Play door is hidden on the course page until Phase 11 (supersedes the disabled "Coming soon" door) | B5 |
| UX pass Q12 (user): the spec's sizes (390×844, 1366×768, 1440×900) are checked by layout tests that set their own viewport; the two Playwright projects stay as they are | A2, A5 checks |
| UX pass Q13 (user): the diagram rows editor: stack = layer rows (name + description) with add, remove and reorder; flow = box rows (name + description) plus arrow rows (from and to as selects, optional label); a "Text view" toggle keeps the text editor; renames keep IDs | B10 |
| UX pass Q14 (user): the Learn door goes straight to "Continue: <topic>, section N"; when every section is read it goes to the topic with the fewest correct quiz answers ("Review: <topic>"), or opens the "Change topic" Sheet if that's unclear | B7 |
| UX pass Part E (cause found 2026-11-27): (1) **map entries are positional.** A `@topic` with lines under it is a course-map entry only inside the map: after `@map`, until the first block that can't be in the map or a `@topic` whose key the map already lists (`import/map-entries.ts`). Any other `@topic` opens a content topic, so plain lines under it (no `@summary`) are ignored and its notes no longer fall into the previous topic's last section. (2) **`matchTopic` checks the key first**, then shared lecture, then name: re-importing a paste no longer adds one topic's sections to another topic that shares a lecture. Different keys that share a lecture still merge silently until step 2e adds the Q7 choice. (3) The reader keeps the Q10 read-time guard (`readerTerms`). (4) The course page waits for `ensureCardPaths()` before reading door counts; the flicker didn't reproduce on the Rich seed, and an e2e test now checks that the Learn door shows a single value | Part E; PROMPTS §3 |
| UX pass Q2 result (user, 2026-11-30): **Literata body text is 450.** After the side-by-side (both themes, 1366 and 390 px) the user picked 450 over 400. Upright Literata is now the one variable file `static/fonts/literata-latin-wght-normal.woff2` (52 KB, replacing the static 400/500/600 files, 64 KB) with `font-weight: 200 900`, preloaded in `app.html`. `--type-body-weight`, `--type-small-weight` and `--type-caption-weight` use the new `--weight-450`; answers and buttons stay 500, strong 600, italic the static 400 file | DESIGN §5 |
| Import: box positions (2026-12-02). Under `@occlusion <file>`, besides `box: <label>` (a label to place, "To place" in the editor), the import now reads `box: <label> @ x y w h` (fractions 0–1 of the image width and height, top-left origin) and at most one `hide: all \| one` (default stays one). Strict: the label, a spaced ` @ ` (the **last** one, so `a @ b @ …` keeps `a @ b` as the label and `user@host` is a plain label), then exactly 4 plain decimals (no sign, exponent or comma); each 0–1, w and h above 0, x + w ≤ 1 and y + h ≤ 1, with `IMPORT_BOX_ROUNDING` (0.001) to spare and then clamped. A bad position is an import error on its line and the label falls back to `unplaced` (never dropped); a second `hide:` or another value is an error (the first stays). Placed boxes get UUIDs at build time and make their cards at import through the same `occlusionBoxCards` the editor uses, so they are exactly as if placed in the editor (and can still be moved there); placed boxes are not de-duplicated (one key can appear twice in a tree), labels still are. The AST keys `boxes`/`hide` are optional, so older replies plan exactly as before (golden snapshots unchanged). The "write only box: lines" error now names all three line forms. The preview's note-kind line adds "N boxes placed, M to place" when there are image cards. Parser in `import/occlusion-parser.ts` (out of `block-parsers.ts`, size rule). The chatbot prompt (`prompt-v2.ts`, PROMPTS.md) does not teach the syntax: it is for hand-written packs. No Dexie change; the stored payload already had `boxes` and `hide` (DATA_MODEL §4.2). |
| Built-in courses: my own packs, real import pipeline, added on request (2026-12-02). The student's three course packs (Information Security, Data Communications, Database Systems II: Import v2 replies, Database II with 4 images they drew themselves) ship in `src/lib/content/builtin/` (texts as lazy `?raw` chunks, images as Vite assets under `images/`, served under the base path and precached by the service worker; nothing in the app shell). `content/builtin/index.ts` is the catalog (id, title, description, text loader, image list). Nothing is added on its own: Welcome has "Add my courses" (below "Try a sample course") and the Shelf has "Built-in courses", both opening the same `BuiltinCoursesSheet` (Sheet + a ChecklistRow per course, all ticked; an added one shows "Added" and can't be picked). Adding runs the real `ImportService` (prepareImages as if attached, preview, commit with topics unread), one course after another; any import error, image that doesn't load, or failed commit throws and is shown in the sheet. kv `builtinCourses` (built-in id → course id, local) records what was added; a course counts as added only while that course is live, so a deleted one can be added again. The Import screen has no entry (its page is already over 300 lines; UX pass step 2e splits it). The sample course and all fixtures are unchanged. |
| Fix: editor link base path (2026-12-02). The card list's "Edit in editor" for image and diagram notes built `/course/<id>/image/<note>` by hand, so on GitHub Pages it dropped `/studyapp` and opened a 404. `CardListService.editorHref` became `editorRoute(type)`, returning the route ID; the cards page passes it to `resolve()` (services can't import `$app`, and unit tests run without Kit). A grep found no other hand-built route hrefs or gotos. New `npm run test:e2e:base` (also a `verify` step): builds with `BASE_PATH=/studyapp`, serves `build/` under `/studyapp/` (`serve-build.ts --base`, 404 outside it) and runs the base-aware `builtin.spec.ts` there (relative navigation; asserts the editor href starts with the base). |
| Try our courses replaces Built-in courses; nothing pre-ticked (2026-12-05). One entry point, "Try our courses" (`ui/home/TryOurCourses.svelte`, was `AddMyCourses`), opens `BuiltinCoursesSheet` (title "Try our courses"): Welcome's **primary** button (in view at 390×844), and on the Shelf the first row under "Your shelf" (no longer at the bottom). "Add my courses", the Shelf's "Built-in courses" and Welcome's "Try a sample course" are gone; no screen says "Built-in courses". The sheet opens with **nothing ticked** (ticks reset on every opening): the student ticks what they need and taps "Add N courses"; a course on the shelf shows "Added" and can't be picked; "Add all N" is a secondary button (shown when 2+ can be added). From Welcome, adding exactly one course opens it (as the sample did); more show the den. Catalog (`content/builtin/index.ts`), in order: **Sample: Network security** (the old sample reply, 8 topics; user's choice to keep it as a list entry), Information Security, Data Communications, Database Systems II, **Internet and Web Programming II** (7 topics), **Systems Analysis and Design** (6 topics, 4 images drawn by Claude with every box positioned, `hide: all`), **Data Engineering** (6 topics); all through the real import pipeline, texts lazy, images precached. `services/sample-course.ts` (`seedSampleCourse`) and `import-wiring.addSampleCourse` are removed: the sample is added like any other entry and recorded in kv `builtinCourses` (`sample`). kv `sampleCourseSeeded` stays in the schema for old data but is no longer written; DATA_MODEL §5's `sampleCourseSeeded`/`builtinCourses` rows predate this ("Add my courses" = Try our courses). Supersedes the Welcome/Shelf/all-ticked parts of "Built-in courses: my own packs" and the Welcome button of "Phase 8.6 Q17". Fix (same day): `Sheet` scrolls inside itself (it had `overflow: hidden`, so the 7-course list hid its buttons on a phone) and takes an optional `footer` snippet pinned at the bottom; the sheet's Add / Add all live there. Enter on a row adds (the ticked courses, or that row's course when none is ticked) instead of ticking; Space still ticks. |
| Try our courses: Little brother / Big brother (2026-12-07). Each catalog entry (`content/builtin/index.ts`) has `group: 'little' \| 'big'`: Basic Science and English Grammar (new, 6 topics, 29 sections, 2 diagrams, no images) are `little`; the sample and the six university packs are `big`. The sheet lists two blocks, Little brother first, each under a plain centred label in the muted text style (text only: not a button, not collapsible); catalog order within a block. The labels live in `BuiltinCoursesSheet` (the catalog module stays lazy-only, rule 9). Nothing pre-ticked, Added, Enter and Add all unchanged; kv `builtinCourses` unchanged, so courses already added are not affected. Editor-link 404 report: already fixed on origin since "Fix: editor link base path" (2026-12-02); the live site's card-list links were checked and all start with `/studyapp/`; a 404 means the device still runs an older cached app (reload it so the service worker updates). |
| UX pass 2a walkthrough (2026-12-04): Welcome **is** step 1 (import or sample), so no walkthrough card shows on Welcome; the card shows on Home (top of the left column) and the course page (under the title). A first run moves past every step already done, a later step counting the earlier ones: 1 a course exists, 2 a course page is open, 3 any course has an exam date, 4 any review event (so students who already study never see it). Settings' "Replay the walkthrough" restarts at step 1 and ignores what is done (kv `walkthrough.replay`). While the card shows, Home's suggestion bubble shows without Yuki (one Yuki per screen). Home's shelf preview shows at most `HOME_SHELF_PREVIEW` (6) courses, then "All N courses"; its nearest-exam order comes with `nearestExam` in 2b. `Screen container` widens a screen to the 1180 px page container (Home with courses; later screens in step 2) | UX_FIX_PASS B2, B3, B11; Q9 |
| UX pass 2b shelf (2026-12-04): **Nearest exam** puts exams from today on first (soonest first), then exams already past (most recent first), then courses with no exam date; ties by name (`compareText`). **A–Z** is `compareText` on the name (then id). **My order** is one order across the whole Shelf (kv `shelf.order`): every section, folders included, shows its courses in the chosen sort, so a folder's `courseIds` keep only the order courses were added. Courses not in the stored order are appended A–Z. Move up/down/top at an end changes nothing. The chosen sort is not stored (Nearest exam each visit); collapsed folders aren't stored either. Folder names compare with `toLowerCase()` after trimming; renaming a folder to its own name in other case is allowed. `FolderService.setFolders` backs the "Add to folder" checklist. Colour changes go through `CourseService.setColor` (the course record) | UX_FIX_PASS B4, Part C; Q6 |
| UX pass 2b-2 Shelf screen (2026-12-05): a book's **one primary action** is "Start review" when it has cards due, else "Open course" (the title is always a link to the course). **Header actions**, wrapping on a phone: Try our courses, Import notes (`/import`, was "+ Add"), Plan (`/planner`), Availability (`/planner#availability`; the planner scrolls to "Your study time" once loaded). "Plan and availability" at the bottom is gone. **Search** is live, ignores case and accents, and needs every word of the query in the title; while searching only shelves with a match show, and "No course matches …" when none do; the "N courses" count ignores the search. **Sections**: each folder in stored order (an empty folder shows "Nothing here yet…"), then "All courses" (hidden when every course is in a folder); a course in two folders is on both shelves. **Drag** only with a mouse-like pointer (`(hover: hover) and (pointer: fine)`), never by touch: in My order a book dropped on another takes its place (`dropOnto` → `FolderService.setOrder`); a book dropped on a folder's shelf is added to it (any sort). The menu is the tap alternative for both. "Add to folder" has its own "New folder" field (a new folder comes ticked). Home's shelf preview is sorted by `nearestExam` | UX_FIX_PASS B4, Part C, A2 |
| UX pass 2c Course page + Exam prep (2026-12-05): both screens use `Screen container` + `PageGrid split`. **Course page:** main = scope, the three doors (Play hidden, Q11: `courseDoors` no longer returns it, `DoorAction` has no `none`), topics; side = the course map (`CourseMapPanel`: how it connects, questions to be able to answer, and the map's `@links` as "How the topics link", topic keys shown as their titles, collapsed behind "Show N" like "How it connects": the sample has 12), See all cards, Add cards by hand, the last import, Delete. The cheat table moved out of the panel into `course-map/CheatSheet.svelte` (a Sheet; column heads sentence case, not Courier), with a pinned "Close" that takes the first focus (Chrome otherwise focuses the scrollable table frame and scrolls the title away); opened by the panel's "Open the cheat sheet" button and the top bar's "Cheat sheet" stamp (Stamp gains `onclick`, a button form). **Exam prep:** main = scope line (now Literata small, not Courier), YukiSays (replaces Yuki + SpeechBubble), status counts, split prompts, Today + plan; side = "Your exam" + form + Back. The form opens when there is no date; "Save exam date" with a date shows "Exam date saved" (status) and collapses to "Exam: Fri 11 Dec 2026[, 09:30] · Change" (`ui/exam/exam-text.ts examSummary`), focus moves to that line; Change reopens it seeded from the saved values, with Cancel. Saving with no date keeps the form open and says so. The page's `{#key}` around the form is gone (the form keeps its own state across the re-plan) | B5, B9; DESIGN §10 |
| UX pass 2d paragraphs (2026-12-05): `engine/paragraphs.ts splitParagraphs(text)` → `Traced<string[]>`. (1) The text splits on blank lines (a line of only spaces counts); two or more paragraphs → returned trimmed and **never split further**, even when long. (2) Otherwise the one paragraph: at most `READING_SPLIT_OVER_WORDS` (80) words (a word = a run of non-space) → returned as is. (3) Over 80: from the paragraph's start, the next break is the **sentence end nearest `READING_TARGET_WORDS` (60) words** after that start (a tie → the earlier one); the part before it is a paragraph; repeat on the rest **while the rest is over 80 words**. The text's own end is not a break point; with no sentence end left the rest stays whole (one 120-word sentence stays one paragraph). (4) A **sentence end** is after a word ending in `.`, `?` or `!` (closing `" ' ) ] ” ’` may follow) when the next word starts with an uppercase letter, a digit, or an opening quote or bracket. Never after `e.g.`, `i.e.`, `etc.`, `cf.`, `vs.`, `approx.`, `Dr.`, `Mr.`, `Mrs.`, `Ms.`, `Prof.`, `Fig.`, `No.`, `St.` (case-insensitive) or a single-letter initial (`J.`): missing a break is harmless, a break mid-sentence is what B8 forbids. Decimals (`3.5`) are inside a word, so never a break. (5) Whitespace inside a paragraph stays as written (single line breaks too); parts are trimmed; no empty paragraphs; blank text → `[]`. Joining the result with spaces gives the input's words in order. (6) The trace has one entry whose `rule` says which case applied: `blank-lines`, `short` or `split`. The stored note text never changes: `learn-material.ts readScreen` joins the result with blank lines, so the Reader's `paragraphsOf` stays as it is. Readings from the test agent (2026-12-07): paragraphs are counted after dropping empty ones (one paragraph between blank lines is the one-paragraph case); a text over 80 words reports `split` even when nothing can be cut; blank text reports `short` | B8 says "nearest each ~60 words" but not when to stop or what counts as a sentence end |
| UX pass 2d-2 Learn (2026-12-07): **Learn door (Q14):** `/course/[id]/learn` without a topic asks `LearnService.continueAt` (`services/learn-continue.ts`) and replaces the URL with `?topic=…&step=N&via=continue|review`; the screen it lands on shows "Continue: <topic>, section N" or "Review: <topic>" (`[data-learn-continue]`). Continue = the first in-scope topic (course order) with an unread section, at step 0 when none of its sections is read, else the first screen of its first unread section. With everything read, **"fewest correct quiz answers" = the lowest share of correct first-attempt Learn (`acquisition`) answers per in-scope topic** (a share, so a short topic isn't picked for being short); it opens that topic's Mixed quiz screen (else step 0). No answers, or a tie for lowest → unclear → the "Change topic" Sheet. The course page's Learn door keeps its counts. **Change topic:** a TopBar button opens a Sheet holding `TopicList`; the old inline picker is gone. **Progress:** "Section n of N" ("All N sections read" after the last; a start summary counts as section 1) with one paw per section, scaled down to at most `LEARN_PAWS_MAX` (12) so they stay on one line at 360 px (`learn-nav.ts sectionProgress`); the Reader's eyebrow prop and `sectionPosition` are gone. **Summary:** one line per sentence (`engine/paragraphs.ts splitSentences`: own line breaks first, then the same sentence ends as `splitParagraphs`); the summary screen carries `lines` instead of `text`. **Reader** columns by window breakpoint (not container query): `--wide` outline `--reader-outline-width` 220 \| text `--measure-reading` \| side `--reader-side-width` 260 (all `minmax(0, …)`); `--desktop`–1279 text + side, outline in a "Sections" Sheet; phone one column, tip above the next button. Read screens use `Screen container` (no more `wide`) | B7 doesn't say how to compare topics of different sizes, where Review lands, or where the "Continue" words show |
| UX pass 2d-2b question screen (2026-12-07): **Learn header** only for a Learn screen's session: the Learn page opens `/study/<id>?unit=learn&topic=<id>&step=<n>&back=…`; the study screen then shows "Learn · <topic>" (`LearnService.topicName`) and a back arrow (`[data-learn-back]`) to that Learn screen (`?topic=&step=`, the session stays saved). The Practice quick quiz also runs with `unit=learn` but has no `topic`, so it keeps the course header and close button. **One Yuki:** the ProgressStrip's runner is off on the question screen (it was a second Yuki); the header Yuki (32 px, top right) is the only one, hidden while a round summary or the phase interstitial shows its own. **StickyFooter** (`QuestionFooter.svelte`) holds Check/Done before the answer and the feedback with Continue / Try again after it, under the card (Screen's pinned `bottom` is no longer used by sessions); the feedback moved out of the ExerciseCard into it | B7 says "keeps the Learn header" but Practice shares `unit=learn`; A5 "one small Yuki" vs the runner in the progress strip |
| UX pass 2e import (2026-12-07): **Intake (Part D):** `Intake {goal: 'learn' \| 'cram', ownNotes, syllabus?}` (`prompt-v2.ts`); the screen shows a Segmented "Learn it / Cram" (default Learn it) and the tick "These are my own notes or summary". `promptGoal`: ticked → `study` (the Just study block, whatever goal is picked), else the picked goal; the course map stores `promptGoal`. Question 1 ("What are you giving it?") is gone with its "I'm giving you: …" line; only the tick adds "I'm giving you: notes or a summary I already made." All three GOAL blocks stay. **Lecture numbers (Q8):** `lectureNumber(name)`: "Lecture 1", "Lecture I", "I", "1" (any case) → 1; Arabic or canonical Roman 1–`LECTURE_NUMBER_MAX` (50); anything else (names, 0, 51+, "IIII", "L1") is null and compares as normalised text. `sharesLecture` compares by number when both sides have one. **Re-import choice (Q7):** `topicMatches(existing, planned)`: the topic with the same key alone; else every topic sharing a lecture, in course order; else the same-name topic; else none. `defaultChoice`: none → new topic; one → "Update <topic>" preselected (key and name matches too); several → no preselection. `TopicChoice` = update `topicId` \| new, keyed by imported topic name like placements, passed to `ImportService.commit(…, goal, choices)`; commit refuses (nothing written) when a topic with several matches has no choice or a choice names a topic outside its matches. "Keep as a new topic" makes a new topic; notes the course already has are still skipped as duplicates (course-wide, as before), so nothing is ever duplicated. **Test readings (2e-2 SPEC-GAPs):** "course order" = existing topics sorted by `order`; commit with no entry in `choices` uses `defaultChoice` (one match → update, none → new, several → refused); an `update` naming a topic outside its matches is refused even with one match; a same-name topic counts only when no key or lecture matched; how update adds sections is not pinned (new sections and notes are added; duplicates skipped course-wide as before); digits are read by value, so "Lecture 01" → 1 | UX_FIX_PASS Part D, B6; PROMPTS §2; Q7, Q8 |
| UX pass 2e-4 import steps (2026-12-07): the import is five steps, one per screen, with the `Stepper` ("Step n of 5"; earlier steps are links back; `import-steps.ts backTarget`: "Check" with nothing checked opens "Paste the reply"). Each step's buttons sit in a StickyFooter (Back + Next / Check / Add to course); moving between steps puts focus on the step's heading. **Course:** a RadioList, "New course" first and picked (its "Course name" field under it), then the courses most recently used first; a search box over `IMPORT_COURSE_SEARCH_OVER` (6) courses (Shelf's `matchesTitle`); `?course=<id>` picks that course but still opens on step 1. **The new course is created when its first paste is checked**, not on Next, so copying the prompt or leaving never leaves an empty course. **Paste:** a paste with text still checks at once and opens Check (preview on paste); Back keeps the text and images. **Check:** the preview, then `ImportTopics`: a topic with matches gets radios "Update <topic>" per match + "Keep as a new topic" (one match preselected; several → none, and "Add to course" stays off with the line "Choose where “X” goes, then add."); the line under the name says "Adds to <topic> · N cards" / "New topic · N cards". **Done:** a reply that ended with @end → Start studying + Import more; stopped or cut → "Paste the next reply" + the resume prompt (no Start studying: spec B6); both go back to an empty paste box, same course. A tapped skipped line opens Paste with that line selected | UX_FIX_PASS B6, Part D; Q7 |
| UX pass 2f diagram rows (2026-12-07): the diagram editor is rows (`ui/figures/DiagramEditor.svelte` → `DiagramRows` + `DiagramArrowRows`), with a Segmented "Rows / Text view"; Text view is the old `DiagramTextEditor` (its rename list is gone: renaming a row keeps the ID). Rows are a `DiagramDraft` (`engine/diagram-draft.ts`: boxes `{key, id?, label, role}`, arrows `{key, from, to, label}`, from/to = box keys); `buildFromDraft` keeps each row's stored ID (a rename keeps its cards), gives a row without one the ID of an unclaimed old node with the same `nodeKey` (as a text edit), else a new one; arrows keep IDs by (from, to) as `mergeDiagram`, so an arrow moved to another box is a new card. **Flow box descriptions** are stored in the node's `role` (DATA_MODEL §4.2 allows it on every node); the text grammar has none, so Text view doesn't show them and `mergeDiagram` now keeps a kept flow node's previous `role`. `checkDraft` refuses: a box with no name or a repeated one; a stack under `DIAGRAM_MIN_STACK_LAYERS` (moved to defaults; `ast.ts MIN_STACK_LAYERS` re-exports it); a flow arrow without both ends, a flow box no arrow touches (the grammar can't hold it), a flow with no arrow. Problems show on their row after a refused save. Removing a box removes its arrows; up/down reorder (stack only, tap buttons); switching kind in the add form keeps the rows (a stack drops the arrows). Back from Text view to Rows only when every line reads. Saving goes through `DiagramService.saveDraft` / `createFromDraft`; `saveText`, `rename` and `DiagramDoc.nodes` stay as tested service API, unused by the UI | UX_FIX_PASS B10; Q13 |
| UX pass 2f-2 image editor (2026-12-07): an image note has one name, occlusion `title` (DESIGN §13: the "Describe the picture (read aloud to blind users)" field). The screen heading is that title, else "Untitled picture", never the file name, and follows the field as it is typed; the field is the first thing in `OcclusionEditor`, under the heading (the "editable heading" of B10; no new stored field). Alt text still falls back to the file name. The picture sits in `ZoomFrame` ("Picture to edit"): one finger draws or moves boxes as before; a second finger cancels what the first started (so a pinch never draws a box) and `ZoomFrame` zooms and pans by the two fingers' midpoint. Hint while labels wait: "Tap a label below, then tap where it goes on the picture." | B10, A7 |
| UX pass review (2026-12-08): no blockers. DESIGN §2 "screens: no styles except grid placement" also covers component files kept in a route folder: a component with styles lives in `lib/ui/` (`ExamForm` → `ui/exam/`, `LearnStep` and `AddedReview` → `ui/learn/`; the Shelf page heading is `SectionHeading`; the Learn "Continue: …" line is `ui/learn/ContinueLine.svelte`). Route files that had styles before the pass are moved when next touched (HANDOFF nits) | DESIGN §2 |
| Skip: leaves the session, no grade, no FSRS change (2026-12-07, branch `feature/skip-lists`). Every question, every card type, in Learn, Practice and Exam prep, has a quiet "Skip" under the main button and on the wrong-answer panel. `engine/queue-moves.ts skipCard`: the current card (also while being cleared after a wrong answer) leaves the queue and backlog; its session card gets `done: true, skipped: true` (`SessionCard.skipped`, DATA_MODEL §3.7), nothing else on it changes, the round's `answers` don't move; cleanup never brings it back. No review event, no replay, no card cache write, no accepted answer: the card comes back next session as it was. A `skip` event (`cardId, sessionId, mode`; DATA_MODEL §3.6) is logged with the snapshot; replay never reads it; `readSections` counts an `acquisition` skip like an answer, so a skipped card never blocks finishing a Learn section. A "Skipped" toast (`SKIP_TOAST_MS`) offers Undo: `SessionService.undoSkip` restores the session as it was before the last skip only when nothing changed since (memory only, one level); the event stays (append-only). The summary shows "Skipped N"; "Cards practised" leaves skipped cards out. On a laptop, the S key skips when focus isn't in a text box. | User request Dec 7 (real use Dec 5) |
| Wrong answer: Continue moves on (2026-12-07). After a wrong answer the main button is **Continue** (`moveOn`: the card being cleared leaves the round with `done: true`, still `failed`); cleanup (once per session, as before) brings every failed, non-skipped card back once, needing one correct; a card moved on again during cleanup is done for the session. So after a wrong answer a card comes back at most once more, never in a loop. **Try again now** (secondary) is the old redo: the card stays as `clearing` and is asked again at once (`firstAttempt: false`); being the student's choice, it doesn't use up the one return. Redo-till-right is no longer forced | User request Dec 7: "Always able to move on … Never a loop" |
| I was right on every typed format (2026-12-07): after a wrong `type`, typed `list` or `ideaUnit` answer, "I was right" is offered until used. `type`: as before (the text joins the accept list; `acceptAdded{reviewEventId}` only when it passes the collision guard). `list` and `ideaUnit`: a `markedRight{cardId, reviewEventId}` event (DATA_MODEL §3.6); replay's `rejudged()` treats it like `acceptAdded{reviewEventId}`; nothing joins an accept list. When the claim counts, `claimRight` makes the card done for this session (`failed: false`, leaves the queue), so neither the round nor cleanup asks it again, and the main button is Continue | User request Dec 7, item 6 |
| Long lists: name N of M; full list optional (2026-12-07). `listPath(M)` = `['listAll']` for M ≤ `LIST_ALL_ONLY_MAX` (3), else `['listPick', 'listNot', 'listN']`: `listAll` is never required for a longer list, and a right `listN` (N = `listRequired(M)`, 4 of 7) counts like any recall answer (status never looked at the path). `CARD_PATHS_VERSION` 1 → 2, so `refreshCardPaths` re-paths stored list cards once; replay clamps a card that was on the `listAll` step to `listN`. **Boxes:** a typed list shows N boxes and "Add another" up to M; the response carries every box (empty ones too) so marks are per box. **Marks** (`markListEntries`, verdict `list = { entries, named, required, total }`): per non-empty box, in order: `right` ✓, `typo` ~ (fuzzy, counted; shows the item's spelling), `duplicate` "2x" (an item an earlier box named; counted once), `wrong` ✗. Valid ≥ N is correct even when not all M were named; below N the title says "n of N needed" (e.g. "3 of 4 needed"). "The answer" lists every item: missed ones first (✗, highlighted), then named ones (✓), each in note order. **Challenge** (Practice sessions only): a quiet "Challenge: name all M" opens all M boxes; grading is unchanged (≥ N right is correct) and the feedback adds "All M named" when every item was named, so a challenge never makes an answer wrong | User request Dec 7, items 2–4 |
| Definition boxes (2026-12-07). **Weight:** self-ticks = key words the student ticked that the app didn't pre-tick; at most `IDEA_SELF_TICKS_FULL` (1) → `full` (pre-ticked all but one and the student ticked the last = full recall); 2 or more → `recognition`, and the verdict is `final`: a correct final answer ends the card for this session (`QueueAnswer.final` → done), so it never repeats (a recognition correct never meets the criterion, which is why it came back). **Pre-tick** (`matchKeyWords`): a key word matches when (a) its normalised text is in the answer as whole words or a fuzzy window, as before; or (b) its words appear in order, each equal to a typed word, or sharing its light stem (`stemWord`: `ies`→`y`, else strip `ing`, `ed`, `es` or `s` while ≥ `STEM_MIN_LETTERS` (3) letters remain; two stems also match when one is the other with its last letter doubled, so "controlling" ~ "controls", "stopped" ~ "stops"), or within `allowedEdits` of it, with at most `KEY_WORD_GAP_MAX` (2) other words between two of its words ("controls traffic" ~ "controls network traffic"); (c) a key word with `/` matches when any `/`-separated alternative matches by (a) or (b) ("a/b" = "a or b"). After Check each key word shows found (pre-ticked ✓), ticked by you, or missed | User request Dec 7, item 7 |
| Skip + lists test readings (SL-2 SPEC-GAPs, 2026-12-07): `moveOn` and `claimRight` throw unless the card is the one being cleared at the head (like `skipCard` for a non-head card); `undoSkip` with no skip to undo returns the session unchanged; `claimRight` on the last card left ends the session (no cleanup for it); a pick verdict's `named` is ascending option indexes; a box naming an already-named item (even with a typo) is a `duplicate` whose `item` is that item; a `markedRight` naming an unknown review changes nothing (like `acceptAdded`); "I was right" on a typed list or idea unit counts whenever the answer logged a review to name | spec-test-writer report, accepted as read |
