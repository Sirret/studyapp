# UX/UI fix pass: spec (Nov 24)

Source: the UX/UI review on the build:test preview with /dev/seed (findings in UX_FINDINGS), the user's notes, and decisions taken since. All proposals were approved by the user. Values below are the spec; where one fails contrast or doesn't fit in practice, stop and ask, don't invent.

Part A amends DESIGN.md (merge it in first, so DESIGN.md stays the single source of truth). Part B lists the screen changes. Parts C and D are the two features waiting: Shelf folders and the two import goals. Part E is the remaining bug.

---

## A. DESIGN.md amendments

**Merged into DESIGN.md (2026-11-24):** A1 → §4, A2 → §10, A3 → §5 and §6, A4 → §6, A5 → §9, A6 → §4.1, A7 → §13. DESIGN.md is the source from now on; this part stays as the record of what was asked.

### A1. Measured starting point
- Contrast is fine: every visible text element passed WCAG AA in both themes. Do not change palette values.
- The problems are size, spacing, width and structure: content capped at 560 px on desktop (about 60% of a 1440 px screen empty), readings as one 130-200-word paragraph, Courier 12 px bold caps labels everywhere, little depth between areas.

### A2. Layout and width
- Page container: max 1180 px, centred in the space next to the sidebar. Gutters 16 px phone, 24 px tablet and desktop. Grid gap 24 px.
- Breakpoints (as tokens, replacing the literal `@media (min-width: 1024px)` leftovers): 768 tablet, 1024 desktop (sidebar), 1280 wide.
- Home, ≥1024: two columns. Left: Where you left off + today's suggestion. Right: shelf preview (nearest exams first) + "All courses". Fits in one screen at 1440x900 with the rich seed.
- Shelf: grid `repeat(auto-fill, minmax(300px, 1fr))` (1 column phone, 2 tablet, 3 at ~1180).
- Reader: ≥1280 three columns: outline 220 px | text max 68ch | key terms + tip 260 px. 1024-1279: text + side column (outline in a Sheet). Phone: one column, tip ABOVE the "Quick questions" button.
- Exam prep ≥1024: plan on the left, exam date + exam settings on the right.
- Course page ≥1024: doors + topics on the left, map / big picture / links on the right; cheat sheet opens in a Sheet (popup), never inline.
- A question (prompt, options, feedback, button) must fit without scrolling at 390x844 and 1366x768. If it can't (long options), the feedback and button stay visible (sticky footer).

### A3. Type and spacing
- Body: 17 px phone, 18 px at ≥1024. Reading text line-height 1.6; UI text 1.45.
- Paragraph spacing 0.8em. Section spacing 24 px phone, 32 px desktop. Card padding 16 px phone, 20 px desktop.
- Labels: minimum 13 px. Courier Prime caps only for one eyebrow label per card or section, letter-spacing 0.06em; everything else in Literata sentence case.
- Max line length for reading text 68ch.
- Literata weight: test 400 vs 450 (variable font) on paper in both themes and pick by eye at 1366 and 390; record the result.

### A4. Depth and separation
- Page = paper; cards = paper-raised with 1 px line-strong border and a soft shadow (new token, e.g. 0 1px 2px rgb(29 34 48 / 0.08)); primary actions keep the oxblood lip.
- List rows: 12 px vertical padding and a 1 px line divider. Sections get a heading and the section spacing above.
- Lamp-light: dark door/cover fills must have a 1 px light border (lamp line) because they sit at about 1.1-1.7:1 against the lamp background (night door measured as almost invisible).

### A5. Yuki
- At most one Yuki per screen. Yuki sits beside its speech bubble (Yuki left, bubble right, tail pointing at Yuki); never stacked above it.
- Question screens: one small Yuki at the top right only.
- Hide Yuki's decorative SVG from screen readers (done in the bug-fix step; keep it that way).

### A6. Book colours (new component token set)
Students can colour each course's book from a fixed set. No free picker. Colour is a hint, never the only signal. Measured contrast of the text on each cover:

| Name | Cover | Text on cover | Contrast |
|---|---|---|---|
| oxblood | #7A2621 | wool #EFE3CC | 7.8 |
| pine | #2E4A3B | wool | 7.7 |
| night | #1C2740 | wool | 11.7 |
| plum | #5B3256 | wool | 8.1 |
| teal | #2F5D62 | wool | 5.8 |
| slate | #3E5A7A | wool | 5.6 |
| brass | #D4B26A | ink #1D2230 | 7.8 |
| blush | #E7B3A6 | ink | 8.6 |

Light covers (brass, blush) need the card's ink border on paper (about 1.6:1 against paper); dark covers need the light border in lamp-light (A4). New courses get a colour in order (oxblood, pine, night, ...).

### A7. Words students see
- Card status chips: "New — retest tomorrow" → "Just learned"; "Needs work" stays; "Provisional" → "Almost there"; "Exam-ready" → "Ready". Keep the internal names.
- "Name for screen readers" → "Describe the picture (read aloud to blind users)".
- Remove the "NEW" label under the title on question screens (or replace it with words a student understands, e.g. "First time").
- Buttons: "Save exam" → "Save exam date".

---

## B. Screen changes (no new features beyond these)

1. **Welcome:** the main button "Try a sample course" visible without scrolling at 390x844 (compact the 3 steps, or put them after the buttons).
2. **First-run walkthrough:** a small Yuki dialogue that walks a new student through 4 steps (import or sample, pick what to study, set an exam date, first session). One step at a time, "Next" and "Skip", never blocks the screen, replay from Settings. Shown once.
3. **Home:** two columns on desktop (A2); one Yuki next to its bubble (A5).
4. **Shelf:** search box (live filter by title); sort: Nearest exam (default), Recent, A-Z, My order; 3-column grid of book cards: cover colour strip (A6), title as the card heading (not a pill), exam line, progress, one primary action; a "…" menu per card: Colour, Add to folder, Move up / Move down / Move to top (shown in My order). Drag and drop to reorder on desktop only while "My order" is active, with the menu as the tap alternative. Header actions: Import notes, Plan, Availability (fill the header's empty space). Delete stays on the course page only (done).
5. **Course page:** layout A2; cheat sheet in a Sheet; hide the Play door until Phase 11.
6. **Import, as steps** (one decision per screen, a step indicator): 1 Course (New course by default, search, recent first; done) → 2 Get the prompt (the two goals, Part D) → 3 Paste the reply (plus attach images/zip, take a photo) → 4 Check (map checklist, warnings, missing images, "couldn't read") → 5 Done: if the reply ended with @end, "Start studying" and "Import more"; if it stopped early, "Paste the next reply" and the resume prompt. Back works at every step; nothing is lost going back.
7. **Learn:** coming in through the Learn door goes straight to "Continue: <topic>, section N" (topic picker becomes a "Change topic" Sheet). Topic summary as short separate lines. Progress: "Section 2 of 6" plus at most one line of paws (cap to the topic's sections). Tip above the button on phone, in the side column on desktop. The question screen keeps the Learn header so it doesn't feel like leaving Learn.
8. **Readings:** split long paragraphs app-side: keep blank-line paragraphs if present; otherwise, a paragraph over 80 words breaks at the sentence end nearest each ~60 words (never mid-sentence). Unit tests.
9. **Exam prep:** layout A2; after saving: a confirmation ("Exam date saved"), then the form collapses to "Exam: <date> · Change". Plain words (A7).
10. **Editors:** diagram editor shows rows (name + description fields, add/remove/reorder) instead of the raw `::` text; a "Text view" toggle keeps the text editor for advanced use; renames keep IDs as now. Image editor heading = the note title (editable), not the file name; the picture can be zoomed on phone; tap a label chip, then tap where it goes (say so in the hint).
11. **Settings:** "Replay the walkthrough".

---

## C. Shelf folders (decided Nov 17)

A course can be in several folders, or none. No mixed studying across a folder yet.
- Folder = name + ordered list of courses. Courses in no folder show under "All courses" at the bottom, so nothing disappears.
- Deleting or renaming a folder never touches courses, cards or history. Removing a course from a folder only removes the link. Deleting a course removes it from every folder.
- Names trimmed, 1-40 characters, unique case-insensitively.
- On the Shelf, folders appear as labelled shelves (sections with a heading and "N courses"), collapsible, with "New folder". "Add to folder" is in each card's menu as a Sheet with a checklist of folders; on desktop a book can also be dragged onto a shelf.
- Data: prefer a kv entry or non-indexed field (no Dexie migration unless unavoidable), DATA_MODEL rows, a FolderService. Phase 9 export must include folders, colours and "My order" (note it in HANDOFF).

## D. Import: two goals (decided Nov 17)

- Visible goals: **Learn it** (default) and **Cram**. "Just study" (cards only) is no longer a button; it is chosen automatically when the student ticks "These are my own notes or summary". Keep all three GOAL blocks in the prompt builder.
- Intake question 1 (one lecture / several / whole course) no longer changes the prompt; remove it (keep the "my own notes" tick).
- Re-import checks, as tests: "Lecture 1" vs "Lecture I" in from: still matches; "update this topic" keeps card IDs and review history; a second import that groups lectures differently (one new topic overlapping several old ones) offers a clear choice and never silently merges or duplicates.

## E. Remaining bug

- **Key terms from the wrong scope.** A Networking section about OSI lists "TCP, UDP, 2NF, partial dependencies"; the last two belong to the databases topic. Terms must come from the current section (fall back to its topic, never the course). Test.
- Minor: course door counts flicker on load (12 then 13). Show the final count only.
