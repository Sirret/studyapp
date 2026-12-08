# Data Model — ER diagram and data dictionary

The single source of truth for every stored field. Code mirrors this file: each entity has a zod schema in `src/lib/db/schemas/<entity>.ts`, and its TypeScript type is `z.infer` of that schema. If code and this file disagree, fix one of them in the same commit.

**Legend for "Kind":**
- **content** — authored data, merged across devices by last-write-wins (`updatedAt`, then `deviceId`); deleted by tombstone (`deleted: true`).
- **cache** — derived; rebuilt by `replay()` from events. Never written anywhere else; never exported.
- **log** — append-only history; never edited or deleted (except archive/replace import of a whole course).
- **local** — device-only; never exported or merged.

---

## 1. ER diagram

![ER diagram](erd.png)

```mermaid
erDiagram
  COURSE ||--o{ TOPIC : contains
  TOPIC ||--o{ CHUNK : "split into"
  TOPIC ||--o{ NOTE : holds
  CHUNK |o--o{ NOTE : "tested by"
  NOTE ||--|{ CARD : generates
  NOTE }o--o| MEDIA : "uses image"
  CARD ||--o{ EVENT : "history of"
  SESSION ||--o{ EVENT : groups
  DEVICE ||--o{ EVENT : records
  COURSE ||--o{ CARD : "owns (denormalised)"

  COURSE {
    uuid id PK
    string name
    enum status "active | archived"
    date examDate "optional"
    enum examFormat "recall | recognition | mixed"
    json settingsOverride "optional"
  }
  TOPIC {
    uuid id PK
    uuid courseId FK
    string name
    int order
    enum placement "unread | read"
    enum priority "high | normal"
  }
  CHUNK {
    uuid id PK
    uuid topicId FK
    int order
    string text
    enum source "notes | generated"
  }
  NOTE {
    uuid id PK
    uuid courseId FK
    uuid topicId FK
    uuid chunkId FK "optional"
    enum type "9 note types"
    json payload "shape set by type"
    uuid mediaId FK "optional, inside payload"
  }
  CARD {
    uuid id PK
    uuid noteId FK
    uuid courseId FK
    string variant
    json path "fixed exercise sequence"
    json caches "fsrs, status, fragile..."
  }
  EVENT {
    uuid id PK
    enum type "review | pretest | selfRated | acceptAdded | skip | markedRight"
    uuid cardId FK
    uuid sessionId FK
    uuid deviceId FK
    int seq
    number ts
  }
  SESSION {
    uuid id PK
    enum mode "acquisition | cram | longterm | onenight"
    number startedAt
    json snapshot "resume state"
  }
  MEDIA {
    uuid id PK
    string hash "sha-256 of stored bytes"
    string sourceHash "sha-256 of original file"
    blob blob "WebP or JPEG"
  }
  DEVICE {
    uuid deviceId PK "kv.deviceId"
    int seq "kv.seq"
  }
```

Not shown: singleton key-value records (`kv`, §5) and the app log (`logs`, §6), which don't relate to other entities.

---

## 2. Common fields (`Meta`) — on every content record

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| `id` | `string` (UUID v4) | ✓ | `crypto.randomUUID()`, immutable | Globally unique ID |
| `createdAt` | `number` | ✓ | epoch ms, immutable | When created |
| `updatedAt` | `number` | ✓ | epoch ms; set by `repo.ts` on every write | LWW ordering |
| `deviceId` | `string` (UUID) | ✓ | the writing device | LWW tie-break |
| `deleted` | `true` | — | present only on tombstones | Soft delete |

---

## 3. Tables

### 3.1 `courses` — content

| Field | Type | Req | Constraints / allowed values | Meaning |
|---|---|---|---|---|
| *Meta* | | ✓ | §2 | |
| `name` | `string` | ✓ | 1–120 chars | Course name |
| `status` | `'active' \| 'archived'` | ✓ | | Archived = stub kept after archive export |
| `examDate` | `string` | — | `YYYY-MM-DD`, local | Exam day; enables cram/planner |
| `examTime` | `string` | — | `HH:mm`, local | Exam start; morning top-up ends before it |
| `examFormat` | `'recall' \| 'recognition' \| 'mixed'` | ✓ | default `mixed` | Chooses cram α (§6.6 plan) |
| `color` | `'oxblood' \| 'pine' \| 'night' \| 'plum' \| 'teal' \| 'slate' \| 'brass' \| 'blush'` | ✓ | on creation: the first in this order no live course uses, then cycling; editable | The course's book colour (DESIGN §4.1) |
| `settingsOverride` | `Partial<Settings>` | — | keys from `kv.settings` | Per-course setting overrides (exercise toggles, spelling mode…) |
| `map` | `CourseMap` | — | §4.6; from an Import v2 reply | How the topics connect, exam habit questions, planned topics, links, cheat table, missing content, resume point |
| `lastImport` | `{ importId: ID; at: number; topicsBefore: TopicBeforeImport[]; mapBefore: CourseMap | null }` | — | replaced by each import; removed by its undo | What undoing the course's latest import needs: the ID on the records it created (undo also removes cards an edit later added to a removed note, which carry no ID), each topic it changed as it was before (`id, placement, priority` and the optional `key, from, summary, partial`), and the course map before (`null` = none). Only the latest import can be undone |

Indexes: `id, status, examDate, updatedAt`.

**Dexie version 4** (UX pass): no index changes; its upgrade (`upgradeToV4` in `db/schema.ts`) turns the earlier pastel colours into book colours by hue (lavender → plum, peach → blush, sage → pine, sky → slate, rose → oxblood, butter → brass). An unknown or missing value takes the first book colour no live course uses, in creation order, then cycling. Only `color` changes, not `updatedAt`. A Phase 9 restore of an older backup reads `color` the same way (`bookColorOf` in `db/course-colors.ts`).

### 3.2 `topics` — content

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| *Meta* | | ✓ | | |
| `courseId` | `ID` | ✓ | → `courses.id` | Owning course |
| `name` | `string` | ✓ | from `@deck` | Topic name |
| `order` | `number` | ✓ | integer ≥ 0 | Position within course (import order) |
| `placement` | `'unread' \| 'read'` | ✓ | default `unread` | Routes cards to acquisition or review |
| `priority` | `'high' \| 'normal'` | ✓ | default `normal` | Topic-level priority |
| `key` | `string` | — | from `@topic <key>` | The topic's id in the course map; absent for `@deck` topics |
| `from` | `string[]` | — | normalised `Lecture I`; absent = none | Lectures it came from (`from:`); re-imports match on these |
| `summary` | `string` | — | from `@summary` | The topic's essence (first screen of Learn) |
| `partial` | `true` | — | | Its reply was cut off inside it; more sections to come |
| `importId` | `ID` | — | UUID, one per import commit | The import that created it; undo of the latest import tombstones what carries it (Phase 8.5). Absent on records made by hand or before 8.5 |

Indexes: `id, courseId, [courseId+order], updatedAt`.

### 3.3 `chunks` — content (a topic's **sections**)

A chunk is a section: `@section` (Import v2), or a legacy `@read` (titled by its `@tag`). The table keeps its name.

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| *Meta* | | ✓ | | |
| `topicId` | `ID` | ✓ | → `topics.id` | Owning topic |
| `order` | `number` | ✓ | integer ≥ 0 | Reading order |
| `text` | `string` | ✓ | from `@read`; `''` for a section with no `@read` | What the student reads |
| `title` | `string` | — | from `@section` (legacy: first `@tag` of its notes) | Section name; the reader's heading |
| `priority` | `'high' \| 'normal'` | — | from `@priority` under `@section` | Section priority |
| `tip` | `string` | — | from `@tip` | Mnemonic shown under the reading; never a card |
| `added` | `true` | — | section "Added by the chatbot (check these)" | Chatbot additions, reviewed apart |
| `words` | `number` | ✓ | computed on write | For reading-time estimates |
| `source` | `'notes' \| 'generated'` | ✓ | `generated` if `[ADDED]` (or legacy `[GENERATED]`) | Shows the AI-generated banner |
| `check` | `true` | — | from `[CHECK]` | Had a `[CHECK]` marker; shown flagged |
| `splitFlag` | `true` | — | set by acquisition | Chunk quiz < 75%; re-check next day |
| `reported` | `true` | — | set by "report wrong" | Hidden from study until edited |
| `importId` | `ID` | — | UUID, one per import commit | The import that created it; undo of the latest import tombstones what carries it (Phase 8.5). Absent on records made by hand or before 8.5 |

Indexes: `id, topicId, [topicId+order], updatedAt`.

**Dexie version 2** (Import v2): no index changes; its upgrade gives each chunk without a `title` the first `@tag` of its notes (in note order), so a legacy `@deck`/`@tag` import reads as a topic with named sections. Every other new field is optional, so older records stay valid (`upgradeToV2` in `db/schema.ts`).

### 3.4 `notes` — content

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| *Meta* | | ✓ | | |
| `courseId` | `ID` | ✓ | → `courses.id` | Denormalised for queries |
| `topicId` | `ID` | ✓ | → `topics.id` | Owning topic |
| `chunkId` | `ID` | — | → `chunks.id` | Set when imported after a `@read` |
| `order` | `number` | ✓ | integer ≥ 0 | Position within the topic (import order); IDs are random, so this keeps file order |
| `type` | `NoteType` | ✓ | §4.1 | Decides the payload shape |
| `payload` | `NotePayload` | ✓ | §4.2, must match `type` | The content |
| `priority` | `'high' \| 'normal'` | ✓ | from `@priority` | Planner value weight |
| `tags` | `string[]` | ✓ | may be empty | From `@tag` |
| `generated` | `boolean` | ✓ | | Came from an `[ADDED]`/`[GENERATED]` section, or its line ended with `[ADDED]` |
| `check` | `boolean` | ✓ | | Flagged: had a `[CHECK]` marker, failed the starred-words check, or the student tapped "This card looks wrong" in the card list (which also suspends its cards; editing the note or un-flagging clears both) |
| `accept` | `Record<string, string[]>` | ✓ | key = card `variant`; may be empty | Grow-as-you-go accepted synonyms |
| `importId` | `ID` | — | UUID, one per import commit | The import that created it; undo of the latest import tombstones what carries it (Phase 8.5). Absent on records made by hand or before 8.5 |

Indexes: `id, courseId, topicId, chunkId, type, updatedAt`.

### 3.5 `cards` — content (structure) + cache (scheduling)

| Field | Type | Req | Kind | Constraints | Meaning |
|---|---|---|---|---|---|
| *Meta* | | ✓ | content | | |
| `noteId` | `ID` | ✓ | content | → `notes.id` | Source note |
| `courseId` | `ID` | ✓ | content | → `courses.id` | Denormalised |
| `variant` | `string` | ✓ | content | §4.3; unique per note | Which part of the note this card tests |
| `path` | `ExerciseKind[]` | ✓ | content | ≥ 1; fixed per variant (plan §5) | Format sequence |
| `suspended` | `boolean` | ✓ | content | default `false` | Excluded from study |
| `importId` | `ID` | — | content | UUID, one per import commit | The import that created it; undo of the latest import tombstones what carries it (Phase 8.5). Absent on records made by hand or before 8.5 |
| `fsrs` | `FsrsCardState \| null` | ✓ | cache | `null` until first credited review | ts-fsrs card state |
| `due` | `number` | — | cache | epoch ms | Next due time: FSRS's `due`; for a card met only in acquisition (no FSRS state yet), the start of the next study day after its last acquisition review (BUILD_PLAN §6.7 handoff) |
| `status` | `CardStatus` | ✓ | cache | §4.4 | Shown label |
| `fragile` | `boolean` | ✓ | cache | | Cram-fragile |
| `weak` | `boolean` | ✓ | cache | | Failed a relearn this session → cram gap 1 |
| `daysCorrect` | `number` | ✓ | cache | ≥ 0 | Distinct days correct since last lapse |
| `pathStep` | `number` | ✓ | cache | 0 ≤ n < `path.length` | Current position in `path` |
| `accuracy` | `{ n: number; correct: number }` | ✓ | cache | | First-attempt accuracy (for MC gating) |

Indexes: `id, noteId, courseId, status, due, updatedAt`.

### 3.6 `events` — log (discriminated union on `type`)

Common to all events:

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| `id` | `ID` | ✓ | UUID | Unique; merge key |
| `ts` | `number` | ✓ | epoch ms | When it happened |
| `deviceId` | `ID` | ✓ | | Recording device |
| `seq` | `number` | ✓ | per-device, strictly increasing | Order within the device (see below) |
| `tzOffsetMin` | `number` | — | integer, −840…840 | Device's minutes east of UTC when logged; replay's study day for this event. Absent on events from before the Fix pass (replay uses the current offset) |
| `type` | `'review' \| 'pretest' \| 'selfRated' \| 'acceptAdded' \| 'skip' \| 'markedRight'` | ✓ | | Discriminant |

`type: 'review'` — every answer in a session:

| Field | Type | Req | Meaning |
|---|---|---|---|
| `cardId` | `ID` | ✓ | Card answered |
| `sessionId` | `ID` | ✓ | Session it happened in |
| `mode` | `Mode` | ✓ | §4.4 |
| `kind` | `ExerciseKind` | ✓ | Exercise used |
| `weight` | `'full' \| 'recognition' \| 'none'` | ✓ | From `kind` (plan §3.3); an `ideaUnit` answer whose key words the student ticked themselves is `recognition` (Decisions log "Phase 8.6 Q1") |
| `firstAttempt` | `boolean` | ✓ | First attempt after a (re)insertion; redo-till-right attempts are `false` |
| `correct` | `boolean` | ✓ | Verdict |
| `responseMs` | `number` | ✓ | Time to answer |
| `chosen` | `string` | — | The option picked / text typed (normalised) |
| `chosenFromCardId` | `ID` | — | If the wrong pick was another card's answer → confusion pair |
| `credited` | `boolean` | ✓ | `false` for same-day acquisition chunk-quiz answers (no FSRS/criterion credit), Learn-door answers (mode `acquisition`) and Practice answers (mode `practice`, which replay skips entirely) |
| `required` | `number` | — | ≥ 1. The card's criterion count in this session after this answer (plan §6.3); replay derives it when absent |
| `hinted` | `boolean` | — | A hint was used. A hinted correct is rated Hard for FSRS and never counts toward the criterion (BUILD_PLAN §6.3). Absence = no hint |
| `verdictKind` | `'exact' \| 'fuzzy' \| 'ideaUnit' \| 'listN'` | — | How a typed answer was graded (BUILD_PLAN §5.1). Absence = exact |

`type: 'pretest'`:

| Field | Type | Req | Meaning |
|---|---|---|---|
| `cardId` | `ID` | ✓ | Pretested card |
| `sessionId` | `ID` | ✓ | |
| `skipped` | `boolean` | ✓ | Student tapped skip |
| `responseMs` | `number` | ✓ | Time before reveal |

`type: 'selfRated'` — never affects scheduling:

| Field | Type | Req | Meaning |
|---|---|---|---|
| `noteId` | `ID` | ✓ | Note practised |
| `cardId` | `ID` | — | If tied to a card |
| `sessionId` | `ID` | ✓ | |
| `kind` | `'flip' \| 'explainIt' \| 'blurt' \| 'redraw' \| 'exampleStudy'` | ✓ | |
| `checked` | `string[]` | — | Checklist items ticked (explain-it / blurt) |
| `missedCardIds` | `ID[]` | — | Blurt triage: cards to bump in priority |
| `rating` | `'again' \| 'hard' \| 'good'` | — | Flip / redraw self-rating |

`type: 'acceptAdded'`:

| Field | Type | Req | Meaning |
|---|---|---|---|
| `noteId` | `ID` | ✓ | Note whose accept list grew |
| `variant` | `string` | ✓ | Answer key |
| `value` | `string` | ✓ | Normalised accepted string |
| `reviewEventId` | `ID` | — | The review re-judged as correct, if any |

`type: 'skip'` — the student skipped a card (Decisions log "Skip: leaves the session, no grade, no FSRS change"). Not an answer: replay never reads it (no FSRS, criterion, status or `pathStep` change). Learn counts an `acquisition` skip like an answer when deciding a section was read (`readSections`), so a skipped card never blocks the section. Undoing a skip keeps the event (append-only):

| Field | Type | Req | Meaning |
|---|---|---|---|
| `cardId` | `ID` | ✓ | Card skipped |
| `sessionId` | `ID` | ✓ | Session it left |
| `mode` | `Mode` | ✓ | The session's mode (§4.4) |

`type: 'markedRight'` — "I was right" on a list or idea-unit answer (Decisions log "I was right on every typed format"). Replay counts the named review as correct, like `acceptAdded` with a `reviewEventId`; nothing is added to an accept list:

| Field | Type | Req | Meaning |
|---|---|---|---|
| `cardId` | `ID` | ✓ | The review's card (merge marks it stale; replay never puts this event in a card's stream) |
| `reviewEventId` | `ID` | ✓ | The review re-judged as correct |

Indexes: `id, ts, cardId, sessionId, type, [cardId+ts]` (unchanged by `tzOffsetMin`, so no Dexie version bump). **Order for replay:** each device's events in `seq` order (a device's clock can jump back; its counter can't), devices interleaved by time: repeatedly take, among each device's next event, the one with the smallest `(ts, deviceId, seq, id)`. Within one device, `seq` ties (never expected) fall back to `ts`, then `id`. With clocks that only move forward this is exactly `(ts, deviceId, seq)`. `sortEvents` in `engine/replay.ts` is the one implementation; `compareEvents` compares two heads (BUILD_PLAN §6.12).

### 3.7 `sessions` — local

| Field | Type | Req | Meaning |
|---|---|---|---|
| `id` | `ID` | ✓ | Referenced by events |
| `mode` | `Mode` | ✓ | |
| `courseIds` | `ID[]` | ✓ | Courses in scope |
| `startedAt` / `endedAt` | `number` | ✓ / — | |
| `plannedMinutes` | `number` | ✓ | From the planner |
| `phase` | `'warmup' \| 'new' \| 'recall' \| 'discrimination' \| 'cleanup'` | ✓ | Current phase |
| `snapshot` | `{ queue: CardId[]; backlog: CardId[]; cards: Record<CardId, SessionCard>; clearing: CardId \| null; cleanup: boolean; round: SessionRound; studySince: number; roundBy?: 'clock' \| 'count' }` | ✓ | The round's cards in play (head = current card), cards not yet in play, per-card state, the card being cleared after a wrong answer ("Try again now" asks it at once; "Continue" moves it on, Decisions log "Wrong answer: Continue moves on"), whether cleanup has started, the current round, when study started or the last break ended, and how rounds pause (`roundBy`: absent or `clock` = Exam prep rounds by `ROUND_MAX_ANSWERS`/`ROUND_MAX_MINUTES`; `count` = Learn and Practice rounds of `LEARN_ROUND_CARDS` cards ending after `LEARN_ROUND_CARDS` answers, no minutes; Phase 8.6) — saved after every answer so a closed tab resumes |

`SessionCard` (plan §6.3, §6.4):

| Field | Type | Meaning |
|---|---|---|
| `phase` | `SessionPhase` | Phase the card was placed in |
| `required` | `number` | Counting corrects needed this session |
| `count` | `number` | Counting corrects so far (reset by a wrong one) |
| `lastFull` | `boolean` | Whether the last counting correct was `weight: 'full'` |
| `failed` | `boolean` | Had a wrong counting answer this session |
| `attempt` | `number` | Presentations so far; seeds derive from `(cardId, sessionId, attempt)` |
| `done` | `boolean` | Criterion met (or warm-up shown), or moved on after a wrong answer, or skipped, or claimed right |
| `firstEver` | `boolean` | Its next answer is its first attempt ever, with no pretest (known-on-first-try can still apply) |
| `skipped` | `boolean` (optional) | Skipped: left the session unanswered (`done` is also true); cleanup never brings it back; counted as "Skipped N" in the summary. Absent = false |

`SessionRound` (plan §6.4):

| Field | Type | Meaning |
|---|---|---|
| `index` | `number` | 1-based round number |
| `startedAt` | `number` | Epoch ms the round started |
| `answers` | `number` | Answers given this round |
| `cards` | `CardId[]` | Cards in play when the round started |
| `ended` | `boolean` | Round over; waiting for Continue, Take a break or Stop here |

Not exported (events keep `sessionId` for grouping).

### 3.8 `media` — content

| Field | Type | Req | Constraints | Meaning |
|---|---|---|---|---|
| *Meta* | | ✓ | | |
| `hash` | `string` | ✓ | SHA-256 hex of the stored (re-encoded) bytes | De-duplication of stored images |
| `sourceHash` | `string` | — | SHA-256 hex of the original file bytes, before EXIF rotation and re-encoding | De-duplication on re-import: the same file always gives the same `sourceHash`, while re-encoding can differ between browsers (Phase 6, Decisions log "Phase 6 Q10–Q13"). Absent on images stored before Phase 6 |
| `mime` | `'image/webp' \| 'image/jpeg'` | ✓ | | Re-encoded on import (EXIF rotation baked in); JPEG only where the browser can't write WebP (Safari/iPhone; Decisions log "Phase 6 Q6–Q7") |
| `width` / `height` | `number` | ✓ | ≤ `IMAGE_MAX_PX` (2000) on long side | Pixels |
| `bytes` | `number` | ✓ | | Size, for storage display |
| `blob` | `Blob` | ✓ | | The image |
| `fileName` | `string` | — | | Original name (for `@occlusion` matching on import) |
| `importId` | `ID` | — | UUID, one per import commit | The import that stored it; undo of the latest import tombstones what carries it (Phase 8.5). Absent on records made by hand or before 8.5 |

Indexes: `id, hash, sourceHash`.

**Dexie version 3** (Phase 6): adds the `sourceHash` index; no upgrade function (older images have no `sourceHash` and are matched by `hash` as before).

**Images are blobs** in this table only: never base64 in JSON, `kv` or localStorage. Phase 9 export writes each referenced blob as a file and restores it by `sourceHash` (then `hash`), so a restore never duplicates an image already on the device (§7).

**`importId` and `lastImport`** (Phase 8.5) are optional and unindexed, so there is no Dexie version bump: undo finds an import's records through the existing `courseId` / `topicId` indexes and filters on `importId`.

---

## 4. Types inside records

### 4.1 Note types and material types

| `NoteType` | Material (for `p0` defaults) | Created by |
|---|---|---|
| `keyterm` | fact | `@keyterms` |
| `fact` | fact | `@fact` |
| `cloze` | concept | `@cloze` |
| `sequence` | procedure | `@sequence` |
| `example` | procedure | `@example` |
| `compare` | comparison | `@compare` |
| `scenario` | comparison | `@scenario` |
| `diagram` | diagram | `@diagram stack \| flow` |
| `occlusion` | diagram | `@occlusion` / image editor |

### 4.2 Payloads (by `type`)

| Type | Payload shape |
|---|---|
| `keyterm` | `{ term: string; meaning: string }` |
| `fact` | `{ term: string; definition: string; keyWords?: string[]; list?: true }` — `definition` is stored without `*…*`; `keyWords` are the starred idea units; `list` when the definition is only starred items (no `rev` card) |
| `cloze` | `{ text: string }` — answers are the `{{…}}` spans, numbered c1, c2… in order |
| `sequence` | `{ name: string; steps: string[] }` (≥ 2) |
| `example` | `{ name: string; steps: { subgoal: string; step: string }[] }` (≥ 2) |
| `compare` | `{ items: string[]; rows: { attribute: string; values: string[] }[] }` — `values.length === items.length` |
| `scenario` | `{ situation: string; answer: string }` |
| `diagram` | `{ kind: 'stack' \| 'flow'; name: string; nodes: { id: ID; label: string; role?: string }[]; edges: { id: ID; from: ID; to: ID; label?: string }[]; layout?: Record<ID, { x: number; y: number }>; sourceMediaId?: ID }` — `stack` has no edges; edge endpoints must exist. `role` is the description: a stack layer's `:: role`, or a flow box's description set in the rows editor (the import grammar has none for flows; Decisions "UX pass 2f diagram rows") |
| `occlusion` | `{ mediaId: ID; boxes: { id: ID; x: number; y: number; w: number; h: number; label: string }[]; hide?: 'one' \| 'all'; title?: string; unplaced?: string[] }` — `x,y,w,h` are fractions in [0, 1]; box `id`s are UUIDs, so deleting or reordering boxes never moves history to another card. `hide`: hide one box at a time (default, absent) or all of them, set per image. `title`: the image's name for screen readers (default: the file name). `unplaced`: labels from the import's `box:` lines not yet given a position; they make no cards until placed (Phase 6). An import's `box: <label> @ x y w h` lines become `boxes` directly and its `hide:` line sets `hide` (Decisions log "Import: box positions") |

### 4.3 Card variants

| Note type | Variants |
|---|---|
| keyterm | `fwd` |
| fact | `fwd`, `rev` (a starred list: `fwd` only, on the list path `listPick → listNot → listN → listAll`, or `listAll` alone for ≤ 3 items; a fact with key words: `fwd` path `mc → ideaUnit`. Phase 8.6) |
| cloze | `c1`, `c2`, … |
| sequence | `seq`, `step:<i>` |
| example | `ex` |
| compare | `row:<r>`, `cell:<r>:<c>`, `which:<r>` |
| scenario | `fwd` |
| diagram (stack) | `layers`, `layer:<nodeId>` |
| diagram (flow) | `node:<nodeId>`, `edge:<edgeId>`, `rebuild` |
| occlusion | `box:<boxId>` (path `occlusionBank → occlusionDrag → occlusionType`; Decisions log "Phase 6 Q3") |

Variant strings are stable: editing a note keeps existing variants (and their card IDs) and only adds/removes the ones that changed.

### 4.4 Enums

| Enum | Values |
|---|---|
| `Mode` | `acquisition`, `cram`, `longterm`, `onenight`, `practice` (Phase 8.6: Practice door; its review events are `credited: false` and replay skips them entirely — Decisions log "Phase 8.6 Q4") |
| `CardStatus` | `unseen`, `learning` ("New — retest tomorrow"), `needs-work`, `provisional`, `exam-ready`, `secure` ("Long-term secure"), `one-night` ("One-night triage") |
| `ExerciseKind` | `cloze`, `firstLetterType`, `fadeStep`, `newInstance`, `sequence`, `parsons`, `subgoalMatch`, `occlusionType`, `occlusionDrag`, `structureRebuild`, `layerOrder`, `nodeCloze`, `edgeCloze`, `categorize`, `oddOneOut`, `whichOne`, `scenario`, `tableRow`, `pickPrinciple`, `mc`, `multiSelect`, `occlusionBank`, `firstLetterBank`, `matching`, `hotspot`, `pretest`, `flip`, `explainIt`, `blurt`, `redraw`, `exampleStudy`, `ideaUnit`, `listAll`, `listN` (recall), `listPick`, `listNot` (choose; Phase 8.6, Decisions log "Phase 8.6 Q1", "Q9") |
| `Weight` | `full`, `recognition`, `none` (mapping in plan §3.3) |
| `Priority` | `high`, `normal` |
| `Placement` | `unread`, `read` |
| `ExamFormat` | `recall`, `recognition`, `mixed` |

### 4.5 `FsrsCardState`

The ts-fsrs 6 `Card` object as stored by the library (due, stability, difficulty, scheduled days, learning steps, reps, lapses, state, last review; v6 removed elapsed days). Stored verbatim; dates as epoch ms. Never edited outside `replay()`.

---

### 4.6 `CourseMap` (on `courses.map`)

From an Import v2 reply (docs/PROMPTS.md §3 FORMAT, §6).

| Field | Type | Meaning |
|---|---|---|
| `bigpicture` | `string[]` | `@bigpicture` lines: how the topics connect |
| `habit` | `string[]` | `@habit` questions that solve most exam questions |
| `topics` | `{ key; title; from: string[]; sections: string[] }[]` | The map's planned topics, for the "N of M imported" checklist and the resume prompt |
| `links` | `{ from; to; how }[]` | `@links` (`a -> b : how`, split at the first " : ") |
| `cheat` | `{ name; items; rows }` | `@cheat` table shown on the course page |
| `missing` | `string[]` | `@missing` lines (legacy `@coverage`); "none" → `[]` |
| `next` | `{ topicKey; section? }` | Where an unfinished import resumes |
| `goal` | `'learn' \| 'study' \| 'cram'` | The intake goal, reused by the resume prompt |


## 5. `kv` — singletons (key → value)

| Key | Value type | Kind | Meaning |
|---|---|---|---|
| `deviceId` | `ID` | local | Created on first launch |
| `seq` | `number` | local | Next event sequence number on this device |
| `schemaVersion` | `number` | local | Dexie migration version |
| `settings` | `Settings` | content | See below |
| `availability` | `Availability` | content | See below |
| `fsrsParams` | `{ version: number; params: number[]; optimisedAt: number }` | cache | Personal FSRS parameters |
| `calibration` | `{ secPerAttempt: Partial<Record<ExerciseKind, number>>; p0: Partial<Record<Material, number>> }` | cache | Rolling medians / measured accuracy; a missing key uses the default |
| `lastExportAt` | `number` | local | For the backup reminder |
| `offline` | `{ persisted: boolean; checkedAt: number }` | local | "Ready offline" status |
| `studyScope` | `Record<CourseId, { topicIds: ID[]; chunkIds: ID[] }>` | content | Per course, the topics and sections every mode studies (SESSION_NOTES §J). No entry, or both lists empty = the whole course; a card is in scope when its note's topic or section is listed (Decisions log "Phase 8.6 Q12") |
| `cardPathsVersion` | `number` (int ≥ 0) | local | The card-path version (`CARD_PATHS_VERSION`) stored cards were last brought onto: when lower, `refreshCardPaths` updates kept cards' `path` once (IDs and events untouched) and replays them (Decisions log "Phase 8.6 Q19") |
| `walkthrough` | `{ step: 1–4; done: boolean; replay: boolean }` | local | The first-run walkthrough (UX_FIX_PASS B2): the step shown on Home and the course page; `done` once finished or skipped; `replay` while a Settings replay runs (then only Next and Skip move it; a first run also moves past steps the student has done). Missing = a first run at step 1 (Decisions log "UX pass 2a walkthrough") |
| `shelf` | `{ folders: { id: ID; name: string; courseIds: CourseId[] }[]; order: CourseId[] }` | local | Shelf folders and "My order" (UX_FIX_PASS Part C; Decisions log "UX pass Q6"). A folder name is trimmed, 1–`FOLDER_NAME_MAX` (40) characters, unique ignoring case; a course can be in several folders or none; a folder's `courseIds` are in the order added. `order` is "My order" across the whole Shelf; courses not in it are appended (A–Z). Deleted courses are dropped when read. Deleting or renaming a folder never touches courses. Missing = no folders, no order. Device-local for now: **the Phase 9 export must carry it** (with course colours) |
| `sampleCourseSeeded` | `true` | local | **No longer written** (2026-12-05): the sample is now the first entry in "Try our courses" and is recorded in `builtinCourses` (`sample`). Kept so older data still reads; nothing reads it. It was set when Welcome's old "Try a sample course" tap added the sample (BUILD_PLAN Decisions log, "Phase 8.6 Q17", "Try our courses replaces Built-in courses; nothing pre-ticked") |
| `builtinCourses` | `Record<string, CourseId>` | local | "Try our courses" entry id (`content/builtin/index.ts`; the sample is `sample`) → the course it made. An entry shows "Added" (and can't be added twice) only while that course is live; after a delete it can be added again (BUILD_PLAN Decisions log, "Built-in courses: my own packs", "Try our courses replaces Built-in courses; nothing pre-ticked") |

`Settings`:

| Field | Type | Default |
|---|---|---|
| `retention` | `number` (0.80–0.95) | 0.90 |
| `spellingMode` | `'fuzzy' \| 'firstLetter'` | `fuzzy` |
| `exercises` | `Partial<Record<ExerciseKind, boolean>>` | `{}`; a missing kind counts as `true`, so a new kind starts enabled |
| `occlusionMode` | `'hideOne' \| 'hideAll'` | `hideOne` |
| `acquisition` | `{ pretest: boolean; path: 'auto' \| 'full' \| 'quick'; deadlineOrder: 'breadth' \| 'depth' }` | `{ true, 'auto', 'breadth' }` |
| `theme` | `'system' \| 'light' \| 'dark' \| 'auto-night'` | `system` |
| `companion` | `'full' \| 'quiet' \| 'off'` | `full` |
| `companionName` | `string` | `Yuki` |
| `haptics` | `boolean` | `true`; the short vibration on a first-attempt correct (DESIGN §11.2), where the device supports it |
| `sounds` | `boolean` | `true`; sound effects (paw tap, snow crunch, low note, stamp), never on reading screens (SESSION_NOTES D7). Zod default, so settings stored before 8.6 still parse |
| `music` | `boolean` | `false`; instrumental music. The toggle is hidden until Phase 10 (Decisions log "Phase 8.6 Q11"). Zod default |
| `debugLogging` | `boolean` | `false` |

`Availability`:

| Field | Type | Meaning |
|---|---|---|
| `weekdayMinutes` | `number[7]` (Mon…Sun) | Default study minutes per weekday |
| `overrides` | `{ date: string; minutes: number }[]` | Per-date changes (`YYYY-MM-DD`) |
| `sleepWindow` | `{ start: 'HH:mm'; end: 'HH:mm' }` | No work planned inside it |
| `examMorningMinutes` | `number` | Top-up time before an exam |

Until the student sets it, `DEFAULT_AVAILABILITY` (`db/schemas/kv.ts`) applies: `DEFAULT_DAY_MINUTES` every weekday, `DEFAULT_SLEEP_WINDOW`, `DEFAULT_EXAM_MORNING_MINUTES`, no overrides.

---

## 6. `logs` — local (app log ring buffer)

| Field | Type | Req | Meaning |
|---|---|---|---|
| `seq` | `number` (auto-increment) | ✓ | Primary key |
| `ts` | `number` | ✓ | epoch ms |
| `level` | `'debug' \| 'info' \| 'warn' \| 'error'` | ✓ | |
| `area` | `string` | ✓ | e.g. `planner`, `session`, `import`, `replay`, `sw` |
| `message` | `string` | ✓ | Human-readable |
| `data` | JSON value | — | Structured detail (engine `trace`, counts, stack) |

Indexes: `++seq, ts, level, area`. Trimmed to `LOG_RING_SIZE` (2000). Exported only via "Export logs".

---

## 7. Export file (`.zip`)

`manifest.json`:

| Field | Type | Meaning |
|---|---|---|
| `formatVersion` | `1` | Bumped on breaking changes; importer migrates old versions |
| `appVersion` | `string` | |
| `exportedAt` | `number` | |
| `deviceId` | `ID` | |
| `scope` | `'all' \| { courseIds: ID[] }` | |
| `includesProgress` | `boolean` | |
| `counts` | `{ courses, topics, chunks, notes, cards, events, media }` | Shown in the import preview |

`data.json`: `{ courses, topics, chunks, notes, cards, events?, settings?, availability? }` — cards **without** cache fields; `events` only if `includesProgress`; `settings`/`availability` only if scope is `all`.

`media/<id>.webp` (or `.jpg` for `image/jpeg`): one file per referenced image. The `media` records (with `hash` and `sourceHash`) go in `data.json` without their blobs; restore pairs each record with its file and skips an image whose `sourceHash` (else `hash`) is already stored (Phase 6 note for Phase 9).

---

## 8. Derived data (computed, never stored as its own table)

| Data | Computed from | Used by |
|---|---|---|
| Confusion pairs | `review` events with `chosenFromCardId` | Distractor ranking, adjacent interleaving, contrastive feedback |
| Today's plan & forecast | Cards, events, courses, `availability` | Planner (re-plan each study day) |
| Retrievability at exam | `fsrs` cache + exam date | Cram triage, planner value |
| Calibration | `review` events | Workload estimates (cached in `kv.calibration`) |
