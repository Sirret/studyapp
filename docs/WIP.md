# WIP — Built-in courses + box positions + editor link fix (side step during exams)

**Where this runs:** branch `feature/builtin-courses`, from `origin/main` 6998631 (the deployed branch), in a separate git worktree at `C:\Users\Sirre\studyapp-builtin` (outside OneDrive). The main working folder (`…\OneDrive\…\study-app`, branch `main`) holds the **unpushed UX pass** (15 commits, 1dbe42a..8535b0f) and its own `docs/WIP.md`. Do not push the UX pass. Leave the line-ending-only diffs in `Input.svelte` and `guide-data-figures.ts` (main folder) alone.

Spec: the user's step brief (2026-12-02); decisions in BUILD_PLAN Decisions log rows "Import: box positions", "Built-in courses: my own packs, real import pipeline, added on request", "Fix: editor link base path"; DATA_MODEL kv `builtinCourses`.

## Checkpoint log

| Date | Phase | Step | Model | What was done | Files | Next | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-02 | Built-in courses (side step) | 0–5 all items + verify | Opus 5.5 | editor link, box positions, built-in courses, tests; unit 2663/2663, e2e verify 96/97 (1 timeout passed alone), test:e2e:base 1/1, shell 101.6 KB | ~47 | user's OK to push → items 6–7 | 8068e20 + docs commit |

## Checklist
- [x] 0 worktree + branch from origin/main; zip (`tests/fixtures/snowpack_builtin_courses.zip`, untracked in the main folder) extracted; `builtin-incoming/` moved into `src/lib/content/builtin/` and deleted
- [x] 1 editor link: `CardListService.editorRoute(type)` returns a route ID, the cards page `resolve()`s it; no other hand-built hrefs; `npm run test:e2e:base` (also in verify)
- [x] 2 `box: <label> @ x y w h`, `hide: all | one` (`import/occlusion-parser.ts`, `ast.ts`, `build-drafts.ts`, `build.ts`, `import-notes.ts`, `engine/cardgen.ts occlusionBoxCards`, preview "N boxes placed, M to place")
- [x] 3 catalog `content/builtin/index.ts`, `services/builtin-courses.ts`, `import-wiring.ts` (`builtinCourseList`, `addBuiltinCourses`), `ui/home/BuiltinCoursesSheet.svelte` + `AddMyCourses.svelte` (Welcome, Shelf), `/dev/ui` row (`BuiltinSheetDemo`)
- [x] 4 tests: `tests/unit/import/occlusion-positions.test.ts`, `tests/unit/services/builtin-courses.test.ts`, `tests/e2e/builtin.spec.ts` (root + /studyapp)
- [x] 5 verify, PROGRESS entry, commit (8068e20 code, then e2e/docs), checkpoint; **now waiting for the user's OK to push**
- [ ] 6 after the OK: delete this WIP.md (commit), `git push origin feature/builtin-courses:main` (fast-forward of origin/main; nothing else), confirm the Pages deploy
- [ ] 7 in the main folder (branch `main` = UX pass): `git merge feature/builtin-courses`; on a conflict in `tests/e2e/visual.spec.ts-snapshots/cozy-components-*.png` keep the UX side (`git checkout --ours`; UX step 1's last item refreshes all snapshots). Then add a row to the UX `docs/WIP.md` Checkpoint log noting the merged side step, keeping **Next: step 1 last item, layout.spec.ts and refreshed visual.spec.ts snapshots**. Remove the worktree (`git worktree remove C:/Users/Sirre/studyapp-builtin`).
