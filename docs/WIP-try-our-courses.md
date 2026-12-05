# WIP — Side step: Try our courses (not the UX pass)

Worktree `../studyapp-courses`, branch `feature/try-our-courses` from `origin/main` (9819c37). Another agent runs the UX pass on `main` in the main folder: never touch that folder or its `docs/WIP.md` (this file is separate so the merge doesn't conflict). **Push only after the user confirms.** Delete this file in the last commit.

Spec (user's request, 2026-12-05):
- A. Add `web2_v1.txt` "Internet and Web Programming II" (7 topics), `sad_v1.txt` "Systems Analysis and Design" (6 topics, 4 images, every box positioned), `de_v1.txt` "Data Engineering" (6 topics) as built-ins; extend `builtin-courses.test.ts`.
- B. "Built-in courses" / "Add my courses" entry points go; ONE "Try our courses" entry opens `BuiltinCoursesSheet`: Welcome primary button, Shelf at the top. Sheet starts with nothing ticked; "Added" rows can't be added twice; "Add all" only secondary. The words "Built-in courses" appear nowhere in the app.
- Q6 answered: the "Try a sample course" button goes; the sample (Network security) becomes the first entry in the Try our courses list. e2e specs that used `[data-try-sample]` add it through the sheet.
- Finish: `builtin.spec` (root + /studyapp) fresh app → Try our courses → nothing ticked → tick one new course → Add → on Shelf, opens; a SAD picture card shows. cozy-components baseline. PROGRESS + Decisions row "Try our courses replaces Built-in courses; nothing pre-ticked". Delete `builtin-incoming/` (untracked).

## Checkpoint log
| Date | Step | What | Next | Commit |
| --- | --- | --- | --- | --- |
| 2026-12-05 | A | 3 courses + 4 SAD images in catalog; builtin-courses.test 27/27 | Part B (conflict check passed: other agent has no edits in the 5 files) | 9f5eeca |
| 2026-12-05 | B | Try our courses on Welcome (primary) + Shelf top; sample is catalog entry 1; nothing pre-ticked, Add all secondary; e2e helper `tests/e2e/our-courses.ts`; cozy baseline; Decisions/HANDOFF/DESIGN/UNVERIFIED rows. builtin+home+course-map+course-delete+sounds 9/9 mobile, layout+visual 39/39 (4 on rerun) | `npm run verify`, PROGRESS, delete this file + builtin-incoming/, show user | (this commit) |

## Checklist

- [x] A1 catalog + files
- [x] A2 tests
- [x] B sample as catalog entry; Try our courses on Welcome (primary) + Shelf (top); nothing pre-ticked; Add all secondary
- [x] e2e: builtin.spec, specs using `[data-try-sample]`, home.spec, cozy-components baseline
- [ ] docs: PROGRESS, Decisions log, HANDOFF/DESIGN mentions
- [ ] tell the user what the UX-pass agent must merge (expected conflicts: `routes/courses/+page.svelte` 2b-2, Decisions log tail, PROGRESS tail)
