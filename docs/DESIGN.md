# DESIGN.md: Snowpack "Cozy — The Den"

**Status: authoritative (replaces the previous DESIGN.md completely).** Source of the values: the 42 mockups on the design canvas "Snowpack — Cozy Design" (SESSION_NOTES §G). The mockups are reference pictures; **this file is the spec.** Where a mockup and this file disagree, this file wins. Reference images, if added, live in `docs/design/screens/`. Yuki's drawing is `docs/design/yuki-cozy.svg` (this replaces `wolf.svg`).

---

## 1. The feeling, in one paragraph
A warm cabin on a snowy night: lamplight, a knitted blanket, kraft paper and stamped labels, a white wolf pup by the stove. **Calm first:** study screens (reader, questions, flashcards) are quiet, and the ornament (fire, snow, window, Yuki big) lives on Home, Welcome, summaries and empty states. Built for **3+ hour sessions**: warm low-glare paper, ink rather than black, a highly readable text face, slow small animations. **Kind, never guilt:** no streak shaming, no red alarms, and wrong answers are gentle.

**Ornament budget:**
- Study screens: at most one small motif (e.g. a paw-trail).
- Home, Welcome and summaries: one illustration plus small motifs.
- Never decoration inside an answer area.

---

## 2. Architecture (unchanged rule, new values)
The look changes by editing **tokens or one component file, never screens.**

| Layer | Folder | Rule |
|---|---|---|
| 1 Base tokens | `src/lib/design/tokens/base.css` | Raw values (the palettes in §3, the type scale, spacing, radii, durations) |
| 2 Semantic tokens | `src/lib/design/tokens/semantic.css` | Meaning names (§4) mapped to base tokens |
| 3 Themes | `src/lib/design/themes/light.css`, `lamp.css` | Semantic values per theme. **Lamp-light** is the dark theme (§4.2). "Follow system" picks lamp for `prefers-color-scheme: dark` |
| 4 Component tokens | Top of each component | e.g. `--btn-primary-bg: var(--ink)` |
| 5 Primitives | `src/lib/ui/primitives/` | Button, Card, Chip, Input, Toggle, Icon, Paw, Snowflake |
| 6 Components | `src/lib/ui/components/` | §7 |
| 7 Delight | `src/lib/ui/delight/` | §8 |
| 8 Layout | `src/lib/ui/layout/` | Screen, Stack, TopBar, BottomNav, Sidebar (desktop), SafeArea |
| 9 Exercises | `src/lib/exercises/` | Built only from layers 5-8 |
| 10 Screens | `src/routes/` | **No styles** except grid placement |

Stylelint `declaration-strict-value` stays on (no raw hex, off-scale px or ad-hoc durations outside layer 1). Every component and state appears in `/dev/ui`, in both themes. Visual-regression snapshots are refreshed in the reskin commit.

---

## 3. Base palette

### 3.1 Light ("cabin")
| Token | Hex | Used for |
|---|---|---|
| `--c-paper` | `#EFE4D0` | App background (with the grain texture) |
| `--c-paper-raised` | `#F3EADB` | Cards, option bubbles, inputs, secondary button fill |
| `--c-paper-sunk` | `#E6D8BE` | Bottom nav, insets, pressed areas |
| `--c-kraft` | `#EAD7B5` | Tags, hanging labels, the "selected" tint |
| `--c-wool` | `#EFE3CC` | Knit band background, light glyphs on dark |
| `--c-snow` | `#FBF8F0` | Yuki's fur, snow, the brightest highlight |
| `--c-ink` | `#1D2230` | Text, outlines, the primary button fill |
| `--c-ink-soft` | `#4A4238` | Secondary text (7.8:1 on paper) |
| `--c-ink-faint` | `#9C8B72` | **Decorative only** (dashes, empty rings): 2.6:1, never text |
| `--c-line` | `#D8C6A6` | Hairlines between rows |
| `--c-line-strong` | `#C9AE86` | Knit band borders, stronger dividers |
| `--c-oxblood` | `#7A2621` | Accent: links, the button lip, stamps, "NEXT", Exam prep, wrong answers |
| `--c-pine` | `#2E4A3B` | Learn mode; correct answers and done states |
| `--c-night` | `#1C2740` | Practice mode; night sky |
| `--c-brass` | `#D4B26A` | Gold rims and labels **on dark fills only** (7.8:1 on ink) |
| `--c-lamp` | `#E0913A` | Fire and lamp glow (illustration only) |
| `--c-keyterm` | `#C79E6E` | Key-term underline |
| `--c-blush` | `#E7B3A6` | Yuki's cheeks and inner ears |
| `--c-frost` | `#E4E8F0` | Yuki's face mask, snow shade |

### 3.2 Lamp-light (dark)
| Token | Hex | Used for |
|---|---|---|
| `--l-bg` | `#231C16` | App background |
| `--l-bg-deep` | `#14100C` | Behind the reader, the deepest areas |
| `--l-surface` | `#2C241C` | Cards, bubbles |
| `--l-line` | `#4A3D30` | Hairlines |
| `--l-text` | `#E3D5BC` | Body text (11.6:1) |
| `--l-text-strong` | `#EFE3CC` | Headings |
| `--l-text-soft` | `#B8A68A` | Secondary text (7.1:1) |
| `--l-text-faint` | `#7D6B55` | **Decorative only** (3.3:1) |
| `--l-accent` | `#D98C70` | Accent and stamps (6.4:1) |
| `--l-lip` | `#8A3A2E` | Primary button lip |
| `--l-amber` | `#E3A35C` | Lamp glow, progress, highlights (7.7:1) |
| `--l-brass` | `#B8964F` | Rims |
| `--l-keyterm` | `#8A6A45` | Key-term underline |
| `--l-correct` | `#9CC7A6` | Correct (8.9:1) |
| `--l-pine` | `#2A4034` | Learn mode fill |

Primary button in lamp-light: fill `--l-text`, label `--l-bg`, lip `--l-lip`.

---

## 4. Semantic tokens
| Semantic | Light | Lamp |
|---|---|---|
| `--bg` | paper | l-bg |
| `--bg-deep` | paper | l-bg-deep |
| `--surface` | paper-raised | l-surface |
| `--surface-sunk` | paper-sunk | l-bg-deep |
| `--surface-tag` | kraft | l-surface |
| `--text` | ink | l-text |
| `--text-strong` | ink | l-text-strong |
| `--text-soft` | ink-soft | l-text-soft |
| `--decor` | ink-faint | l-text-faint |
| `--line` | line | l-line |
| `--line-strong` | line-strong | l-line |
| `--outline` (borders of pressables) | ink | l-text |
| `--btn-primary-bg` / `-fg` / `-lip` | ink / paper-raised / oxblood | l-text / l-bg / l-lip |
| `--accent` | oxblood | l-accent |
| `--on-accent` | paper-raised | l-bg |
| `--mode-learn` | pine | l-pine |
| `--mode-practice` | night | l-bg-deep |
| `--mode-exam` | oxblood | l-lip |
| `--mode-play` | brass | l-brass |
| `--rim` | brass | l-brass |
| `--correct` | pine | l-correct |
| `--wrong` | oxblood | l-accent |
| `--keyterm` | keyterm | l-keyterm |
| `--glow` | lamp | l-amber |

**Correct and wrong never rely on colour alone:** correct = pine plus a paw stamp ✓ plus the word "Correct"; wrong = oxblood dashed border plus ✕ plus a gentle shake. No bright red anywhere.

**Contrast is settled:** every visible text element measured WCAG AA in both themes (UX review, 2026-11-24). Palette values in §3 do not change; the fixes are size, spacing, width and structure (§5, §6, §10).

### 4.1 Book colours (component token set)
Students colour each course's book from this fixed set (no free picker). Colour is a hint, never the only signal: the title, exam line and progress always say the same in words. The covers use the same hex in both themes.

| Name | Cover | Text on cover | Contrast |
|---|---|---|---|
| oxblood | `#7A2621` | wool `#EFE3CC` | 7.8 |
| pine | `#2E4A3B` | wool | 7.7 |
| night | `#1C2740` | wool | 11.7 |
| plum | `#5B3256` | wool | 8.1 |
| teal | `#2F5D62` | wool | 5.8 |
| slate | `#3E5A7A` | wool | 5.6 |
| brass | `#D4B26A` | ink `#1D2230` | 7.8 |
| blush | `#E7B3A6` | ink | 8.6 |

- **Borders:** light covers (brass, blush) sit at about 1.6:1 against paper, so they get the card's ink border; dark covers get the 1 px lamp line in lamp-light (§6).
- **Assignment:** a new course takes the first colour in this order (oxblood, pine, night, plum, teal, slate, brass, blush) that no other course uses, then cycles.
- **Older courses:** the earlier pastel set maps by hue (lavender → plum, peach → blush, sage → pine, sky → slate, rose → oxblood, butter → brass); an unknown or missing value gets the first free colour (Decisions "UX pass Q3").

---

## 5. Typography
| Role | Font | Size / line-height | Notes |
|---|---|---|---|
| Display (screen titles, section titles) | **IM Fell English**, italic | 30-34 px / 1.1-1.15 (desktop up to 44) | Short headings only. **Never body, answers or buttons** |
| Wordmark and small headings | **IM Fell English SC** | 17-19 px, letter-spacing 0.08-0.1em | "Snowpack", "How it works", "Topics" |
| Body, questions, answers, buttons | **Literata** variable (body 450, 500, 600; italic 400) | **17 px phone, 18 px from desktop (≥ 1024)**; UI text line-height **1.45** | The workhorse. Answers 18 px |
| Reading text (reader, summaries) | **Literata** | Body size, line-height **1.6**, max line length **68ch**, paragraph spacing **0.8em** | Long readings are split into short paragraphs (§10 Reader) |
| Small labels, meta, counters, status | **Literata**, sentence case | At least **13 px** | "Section 2 of 6", "Just learned", counts. Not uppercase, not Courier |
| Eyebrow (one per card or section) | **Courier Prime** 700 | 13 px UPPERCASE, letter-spacing **0.06em** | The only Courier caps text: one per card or section. Stamps and the mode door labels (LEARN…) count as that card's eyebrow (Decisions "UX pass Q5"). Never more than ~6 words |

**Type scale (px):** 13, 15, 16, 17, 18, 20, 26, 30, 34, 44. No text below 13 px; secondary body text no smaller than 15 px.

**Literata weight:** body text (body, small, caption) is **450**, from the variable font (`literata-latin-wght-normal.woff2`, one file for every upright weight); answers and buttons 500, strong 600. Italic stays the static 400 file. The user picked 450 over 400 after a side-by-side in both themes at 1366 and 390 px (2026-11-30; Decisions "UX pass Q2").

**Fonts must work offline.** Self-host them (e.g. `@fontsource/literata`, `@fontsource/im-fell-english`, `@fontsource/im-fell-english-sc`, `@fontsource/courier-prime`; verify the package names). Use the Latin subset only and only the weights listed. Have the service worker precache them. **No Google Fonts link at runtime.** Fallback stack: `Georgia, serif` (Courier: `'Courier New', monospace`).

---

## 6. Shape, spacing, depth, texture
- **Spacing scale (px):** 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 32.
  - Page gutters: 16 px phone, 24 px tablet and desktop. Grid gap 24 px.
  - Section spacing (above each section heading): 24 px phone, 32 px desktop.
  - Card padding: 16 px phone, 20 px desktop.
  - List rows: 12 px vertical padding, a 1 px `--line` divider between rows.
  - Paragraph spacing in reading text: 0.8em.
- **Radii:**
  - `--r-xs` 3 px (stamps and tags)
  - `--r-sm` 8 px (asides, small cards)
  - `--r-md` 12-14 px (cards, the hero frame)
  - `--r-pill` 30 px (buttons)
  - `--r-full` 50% (rings)
  - **Mode doors use an arch:** `56px 56px 6px 6px`
  - **Flashcards use a soft tab shape:** `26px 26px 20px 20px`
- **Borders:** pressables (buttons, inputs, option bubbles, chips) get a 2 px `--outline`; cards get a 1 px `--line-strong` border; dividers 1 px `--line`; dashed 1.5 px for "trap" asides, empty rings and stamps.
- **Depth and separation:** the page is paper, cards are paper-raised, so areas read apart:
  - Page: `--bg` (paper). Cards: `--surface` (paper-raised), 1 px `--line-strong` border and the soft card shadow `0 1px 2px rgb(29 34 48 / 0.08)` (a token; the one soft shadow allowed).
  - Primary button: `box-shadow: 0 3px 0 var(--btn-primary-lip)` (the lip). Primary actions keep the oxblood lip.
  - Raised paper (hanging tags, sticky notes, speech bubbles): `2px 3px 0 rgba(29,34,48,.2)`
  - Mode doors and rims: `inset 0 0 0 3px var(--rim)`
  - Sections get a heading and the section spacing above them.
  - **Lamp line:** in lamp-light, dark door and cover fills (pine, night, oxblood…) sit at about 1.1-1.7:1 against the lamp background, so they get a 1 px light border (the lamp line).
  - No glass or gradients.
- **Textures** (layer-1 CSS classes, applied by Screen and Card, never by screens):
  - `.grain`: an SVG fractal-noise data URI over `--bg` (light theme at about 13% opacity, lamp theme about 8%).
  - `.knit`: a 12 px knitted zig-zag band (oxblood V stitches on wool), with a 1 px `--line-strong` above and below. Used once under the top bar.

---

## 7. Components (layer 6). Build each in `/dev/ui` first

**Paw glyph:** the shared motif, one path plus 4 toes, used everywhere:
```svg
<g><path d="M12,22 C7,22 5,18 7,15 C9,12 10,11 12,11 C14,11 15,12 17,15 C19,18 17,22 12,22 Z"/><circle cx="6" cy="9" r="2.3"/><circle cx="10" cy="5.5" r="2.4"/><circle cx="14" cy="5.5" r="2.4"/><circle cx="18" cy="9" r="2.3"/></g>
```

| Component | Spec |
|---|---|
| **PawButton (primary)** | Full width, min-height 56 (60 for the hero CTA), radius pill, fill `--btn-primary-bg`, label Literata 18/500 `--btn-primary-fg`, lip shadow. Left: a 40 px wool circle holding an oxblood paw. Optional right meta in Courier 13 (e.g. "2 questions"). **Press:** moves down 2 px, the lip shrinks to 1 px, and a paw-press appears (§8) |
| **Button (secondary)** | Same shape, fill `--surface`, 2 px outline, ink label. Leading paw in a dashed ring |
| **Link button** | Literata 17, `--accent`, min-height 44 |
| **ModeDoor** | Arch radius, 2 px outline plus brass inset rim (plus the lamp line in lamp-light, §6), fill = mode colour. **The Play door is hidden until Phase 11.** Icon, then Courier 14/700 tracked label (LEARN / PRACTICE / EXAM PREP / PLAY; the door's one eyebrow), then a 13 px hint. A 6 px brass dot as a "has work" indicator. **Door label colour follows the fill:** dark fills (pine, night, oxblood) use wool (`#EFE3CC`) text and icons; light fills (brass, and any snow/paper door) use ink (`#1D2230`). Expose it as a component token (`--door-label`) set per variant, never hard-coded in the screen. Same rule in lamp-light, using that theme's text-strong / bg values |
| **OptionBubble ("toe-bean")** | `--surface` with a 2 px outline, radius 14, min-height 56. Left: a round letter bean (A/B/C/D). States: selected (kraft tint plus thicker outline), correct (pine outline plus paw stamp), wrong (oxblood dashed plus ✕ plus shake), revealed-correct (pine outline) |
| **Chip** | Pill, `--surface`, 1.5 px outline, Literata 15. Selected: ink fill with a paper-raised label |
| **Input** | `--surface`, 2 px outline, radius 12, height 52, Literata 18. Focus: 3 px `--accent` ring. The first-letter hint shows as faded letters. Hint state shows the revealed letters underlined |
| **Card** | `--surface`, 1 px `--line-strong` border, the soft card shadow (§6), radius `--r-md`, padding 16 px phone / 20 px desktop. At most one motif and one eyebrow |
| **ListRow** | 12 px vertical padding, a 1 px `--line` divider between rows, min-height 44 |
| **BookCard** (Shelf) | A Card with a cover colour strip (§4.1), the course title as the card heading (not a pill), the exam line, progress, one primary action and a "…" Menu button (Colour, Add to folder, Move up / Move down / Move to top in My order) |
| **YukiSays** | Yuki on the left, the speech bubble on the right, the bubble's tail pointing at Yuki. Never stacked above or below. Replaces every bubble-over-Yuki layout |
| **Eyebrow** | The one Courier caps label of a card or section (§5) |
| **Menu** | A "…" button that opens a short list of actions (touch-sized rows, Esc and an outside tap close it, focus returns to the button). Every drag on the Shelf has its tap alternative here |
| **SearchField** | An Input with a search icon and a clear button; filters live as the student types |
| **Stepper** | The import step indicator: "Step 2 of 5" plus the step names, the current one bold; earlier steps are links back (nothing is lost going back) |
| **WalkthroughCard** | A small YukiSays card for the first-run walkthrough: one step at a time, "Step N of 4", Next and Skip. Never modal, never covers the screen |
| **StickyFooter** | Holds a question's feedback and its button; sticks to the bottom of the viewport when the question is taller than the screen, so the button and feedback stay visible |
| **ZoomFrame** | A picture with zoom in / zoom out buttons (and pinch) for editing on a phone; two fingers also pan it (the image editor keeps one finger for drawing boxes) |
| **Toast** | One line on `--surface-sunk` with a 2 px `--line-strong` border, radius `--r-md`, min-height 44, small text, and one ghost action ("Skipped. It comes back next session." · Undo). In the page flow above the question (never covers the answer or the StickyFooter); closes itself after `SKIP_TOAST_MS`; `role="status"`. Rises in (opacity/transform), none under reduced motion |
| **Question footer actions** | Before Check: Check, then a quiet ghost **Skip**. After a wrong answer: **Continue** (primary), **Try again now** (secondary), **I was right** (ghost, typed formats, until used), **Skip** (ghost). After a right answer or a claim: Continue only. Never a loop (Decisions log "Wrong answer: Continue moves on") |
| **List card boxes** | N boxes (Input) and a ghost "Add another" up to M; in Practice a ghost "Challenge: name all M". After Check each box gets a mark in a 44 px column: ✓ `--correct` (counted), ~ `--correct` (typo, with "Spelled …" under the box), 2x `--correct` (duplicate, counted once), ✗ `--wrong` (not on the list). "The answer" lists every item: missed ones first in a dashed `--wrong` box on `--surface-sunk` with ✗, then named ones with ✓. Below N the feedback title reads "3 of 4 needed" |
| **DiagramRows** | The diagram editor's rows: stack = layer rows (name + description) with add, remove and reorder; flow = box rows (name + description) plus arrow rows (from, to, optional label). A "Text view" toggle opens DiagramTextEditor |
| **Flashcard** | Tab radius, a slight stacked-deck offset behind it (two cards peeking), Literata 22-26 for the front term. Flips in 3D (§8). "Hint" is a link button that reveals the first 3 words |
| **PawTrail (progress)** | A row of small paws: done = solid ink, current = oxblood (gently pulsing opacity), upcoming = dashed `--decor` outline. Plus Courier meta "§2 of 3 · 3 min". It replaces bars everywhere |
| **PawRing (section status)** | 22-28 px circle: done = solid fill plus paw, current = outline paw (pulse), not started = dashed `--decor` ring |
| **Stamp** | Courier 12-13/700 uppercase, 1.5 px solid or dashed `--accent` border, radius 3, rotated −2° to 4°, on `--surface`. "EXAM TRAP", "NEXT", "ADDED". A stamp is its card's one eyebrow. It can be a link or a button with a 44 px target (the course page's "Cheat sheet" stamp opens the cheat sheet Sheet) |
| **TrapAside** | A dashed accent box, radius 8, with a Stamp label overlapping the top edge |
| **KeyTerm** | `<dfn>`: weight 600, normal style, 2 px `--keyterm` underline |
| **HangingTag** | A kraft label with a punched hole, rotated about 4°, raised-paper shadow. Hero greetings only |
| **TopBar** | 44 px icon buttons (back, settings), centre wordmark (IM Fell SC 19) or Courier breadcrumb, then the knit band |
| **BottomNav (mobile)** | `--surface-sunk`, 1.5 px top outline. Tabs: Den (home), Shelf (courses), Import notes, plus Play when Phase 11 lands. Active tab: weight 600 plus a 10 px oxblood paw under the label. Min-height 60 |
| **Sidebar (desktop ≥ 1024 px)** | 260 px, the same items, plus Yuki small at the bottom **only when the screen shows no Yuki of its own** (§9) |
| **ReadinessMeter** | A paw-trail of 10 paws (filled = ready share) plus Courier "68% exam-ready"; per-topic rows reuse PawRing |
| **ChecklistRow** (import map, scope picker) | PawRing plus a title, a 44 px row, an indented section list |
| **Toggle** | 52×32 track; on = ink with a paw on the knob |
| **Sheet / Dialog** | `--surface`, 2 px outline, radius 14 at the top, a knit band at the top edge. Used for secondary panels: the cheat sheet, "Change topic", the reader outline at 1024-1279, a book's colour and folders |
| **EmptyState** | Yuki (napping, waiting or curious), one line in Literata, one action. From the "Empty & error states" mockup |
| **OcclusionFigure** (Phase 6, `ui/figures/`) | The image as-is (`alt` = the note's title, else file name) with HTML boxes placed by percentage over it. Covered box: `--surface-sunk` fill, `--outline` border, `--r-xs`, a "?" in `--type-small-size`; the asked box is `--frost` with a `--line-strong` border. Tappable boxes are real buttons with names (focus ring `--accent`). After checking: `--correct` / `--wrong` on the answered box. Hide one (others visible) or hide all, per image |
| **DiagramFigure** | SVG from the engine's layout: nodes as `--surface` boxes with an `--outline` stroke, arrows and arrowheads in `--line-strong`, labels in `--type-small-size`. The hidden or asked node is `--frost` with a "?"; focus ring `--accent`. Tappable nodes get transparent buttons over them. A visually hidden text list of every layer/arrow for screen readers. Too big: a one-line "too big to draw, edit as text" |
| **PlaceExercise** / **ConnectExercise** | Place: the label chip over an OcclusionFigure with every box covered; drag the chip onto a box, or tap a box (same verdict). Connect: tap the start node, then the end node, to add an arrow; arrows are removed from a Chip list under the drawing; after checking, missing arrows show dashed and extra ones `--wrong` (✕) |
| **ShowOriginal** | A link button after checking a diagram with a source image; opens a Sheet with the picture |
| **OcclusionEditor** | The figure with draggable boxes, plus `OcclusionBoxControls`: step buttons (←↑↓→, bigger/smaller, 44 px), label Input, delete; a tray of unplaced labels as Chips (tap a chip, then tap the picture); a Segmented "Hide one / Hide all". Every drag has a button alternative |
| **DiagramTextEditor** | A monospace textarea in the import arrow grammar, a live read-only DiagramFigure, unreadable lines listed under it, and a rename list (one Input per node) that keeps IDs |
| **Yuki** | §9 |

---

## 8. Motion and delight (layer 7)
All motion uses **only `transform` and `opacity`**, never blocks input, and is **off under `prefers-reduced-motion`** (`* { animation: none !important }` inside delight and the Yuki styles). The session controller triggers it; exercise components never do.

| Name | Where | Spec |
|---|---|---|
| `paw-press` | Any PawButton or OptionBubble tap | A paw at the touch point, 20 px, scale .6 → 1, fades out, 300 ms |
| `stamp` | Correct answer, a card reaching exam-ready, "Know it" | Scale 1.7 → .9 → 1 with rotate −20° → −8°, opacity 0 → 1, about 450 ms |
| `pawstep` | PawTrail advancing | The new paw drops in: translateY −6 → 0, scale 1.25 → 1, 400 ms |
| `pawin` | The current paw or ring | Opacity .35 → 1, 2.4-2.6 s alternate, infinite |
| `card-flip` | Flashcard | rotateY 0 → 180°, 450 ms ease, `backface-visibility: hidden` |
| `card-fly` | Still learning / Know it | translateX ±120% plus rotate ±12°, 350 ms; the next card rises (`riseA`/`riseB`: translateY 12 → 0, opacity) |
| `nudge` / shake | Wrong answer | translateX 0, −6, 6, −3, 0 over 300 ms (once) |
| `press` | Button press | translateY 3 px while pressed; the lip disappears (`pshadow`) |
| `fall` | Snow on Welcome, Home, empty states | Flakes translateY −20 → 110 px, opacity 0 → 1 → .2, 9 s linear infinite, staggered delays. ≤ 8 flakes |
| `flicker` | Stove fire and lamp glow | Opacity .78 ↔ 1, 3.6 s |
| `sway` | Hanging tag | rotate 4° ↔ 1.5°, 5 s |
| `count-up` | Summary numbers | 600 ms (opacity and transform only; the number text updates via JS) |
| `march` / `slot` | Put-in-order drag | A dragged item lifts (`lift`: translateY −4, raised shadow); the slot pulses |

**Sounds** (from SESSION_NOTES §D7): a soft paw tap, a snow crunch on correct, a low soft note on wrong, a stamp sound on exam-ready. They have their own toggle and never play during reading.

---

## 9. Yuki
- **Source:** `docs/design/yuki-cozy.svg`. Keep the group ids: `#tail #body #head #ear-l #ear-r #eyes #bandana #zz`. A white wolf pup: tall ears with blush, a frosted face mask, a cheek ruff, a bushy tail and an **oxblood bandana**. Never a cat.
- **States** (animate only those groups, transform/opacity only):

  | State | When | Motion |
  |---|---|---|
  | idle | Home, reader footer | `breathe` (scaleY 1 ↔ 1.018, 4.5 s) plus a slow `wag` (rotate 0 ↔ −11°, 2.4 s) |
  | happy | Correct streaks, summary | `wagup` (−14° ↔ −30°) plus `hop` (translateY −6 px) |
  | thinking | Waiting for an answer, loading | `ear` tilt on one ear, blink |
  | sleepy | Nothing due, late night, one-night mode | slow breathe plus `zz` drifting up |
  | celebrate | Topic done | happy plus a stamp nearby |

- **Placement:** big (about 100-180 px) on Welcome, Home, summaries and empty states; small (32-64 px) in the reader footer and sidebar. **Never inside the question or answer area.**
  - **At most one Yuki per screen** (the Sidebar's Yuki counts; it hides when the screen has its own).
  - Yuki sits **beside** its speech bubble (YukiSays: Yuki left, bubble right, tail pointing at Yuki), never stacked above it.
  - Question screens: one small Yuki at the top right only.
  - Yuki's decorative SVG is hidden from screen readers (`aria-hidden` on the wrapper; the sleepy "zz" are paths, not text).
- **Settings:** Yuki = full / quiet (small and static, no hops) / off (no Yuki; functional feedback stays). No guilt copy, ever.

---

## 10. Layout and breakpoints
- **Breakpoints are tokens** (`src/lib/design/tokens/breakpoints.css`, custom media compiled at build time): `--tablet` 768, `--desktop` 1024 (the Sidebar appears), `--wide` 1280. Write `@media (--desktop)`, or `@media not all and (--tablet)` below one; a px width literal in `@media` anywhere else fails `tests/unit/lint/breakpoints.test.ts`.
- **Page container:** max 1180 px, centred in the space next to the Sidebar. Gutters 16 px phone, 24 px tablet and desktop; grid gap 24 px.
- **Mobile first** at 360-430 px: bottom nav, one column.
- **Desktop ≥ 1024:** Sidebar (260) plus the container. Screens:
  - **Home:** two columns. Left: Where you left off + today's suggestion. Right: shelf preview (nearest exams first) + "All courses". Fits one screen at 1440×900 with the rich seed.
  - **Shelf:** grid `repeat(auto-fill, minmax(300px, 1fr))` (1 column phone, 2 tablet, 3 at ~1180).
  - **Course page:** doors + topics on the left; map / big picture / links on the right. The cheat sheet opens in a Sheet, never inline.
  - **Exam prep:** the plan on the left; exam date and exam settings on the right.
  - **Reader:** at `--wide` three columns: outline 220 px | text max 68ch | key terms + tip 260 px. From `--desktop` to 1279: text + side column (key terms + tip), the outline in a Sheet. Phone: one column, the tip **above** the "Quick questions" button.
  - **Flashcards:** big centred card plus a deck panel, with keyboard hints (Space flip, ← still learning, → know it, H hint).
- **A question fits:** the prompt, options, feedback and button fit without scrolling at 390×844 and 1366×768. When they can't (long options), the feedback and button stay visible in a StickyFooter.
- Every drag has a tap alternative (up/down buttons, a Menu, or tap-to-place). Touch targets ≥ 44 px.

---

## 11. Accessibility (non-negotiable)
- Text contrast ≥ 4.5:1 in both themes (the values in §3 already pass). `--decor` is never used for text.
- Real `<button>`, `<a>` and `<label>`. Icon-only buttons get `aria-label`. Decorative SVG gets `aria-hidden`. Progress paws have one `role="img"` with an `aria-label` ("Section 2 of 3").
- State is never shown by colour alone (icons and words alongside).
- Reduced motion disables all decorative animation; essential feedback becomes an instant state change.
- Focus ring: 3 px `--accent`, offset 2 px, always visible on keyboard focus.

---

## 12. Screens and phases
Each screen is built when its phase arrives, from these components. The mockup names match the canvas.

| Mockup | Route / feature | Phase |
|---|---|---|
| Welcome, Home, Today | `/`: first visit (Try our courses), returning home | **Reskin** (exists) · Welcome refinements 8.6 |
| Courses | Shelf / course list | 8.6 (SESSION_NOTES A11) |
| Import · questions, Import · preview | `/import` | **Reskin** (built in Import v2) |
| Course, Cheat sheet | `/course/[id]`, course map panel | **Reskin** |
| Pick what to study | Scope picker → mode | 8.6 |
| Meet the terms, Match check | Learn: terms plus matching | 8.6 |
| Reader, Question + look-back, Topic done | Learn reader flow | 8.6 (reader exists → rework) |
| Flashcards, Quiz typed / list / order, Session summary | Practice | 8.6 |
| Exam prep, Planner, One-night mode | Exam prep, planner, one-night | **Reskin** (built in 7/8) |
| Make a card by hand, Browse & edit, Review "Added by the chatbot" | Manual cards, card list (8.5), added review | 8.6 (the card list exists → reskin) |
| Settings | `/settings` | 8.6 (SESSION_NOTES A11) |
| Backup & export, Install & offline | Transfer, PWA | 9 |
| Empty & error states | Across the app | 10 (polish) |
| Play hub | `/play` | 11 |
| Dark mode screens | The lamp theme | **Reskin** (tokens) |
| Desktop screens | The layouts in §10 | Every phase builds its screens responsively; Reskin adds the Sidebar |
| (UX review findings) | Width, type, depth, Yuki placement, book colours, Shelf folders, import steps, editors (`docs/UX_FIX_PASS.md`) | **UX/UI fix pass** (done 2026-12-08) |

**Known mockup issues to correct when building:** the cheat sheet's "How it connects" paragraph overflows on mobile (make it collapsible); all numbers in the mockups are placeholders.

---

## 13. Words students see
Plain words a student understands; the internal names in code and data stay as they are.

| Where | Shown | Internal |
|---|---|---|
| Card status chip | "Just learned" | `learning` (was "New — retest tomorrow") |
| Card status chip | "Needs work" | `needs-work` |
| Card status chip | "Almost there" | `provisional` |
| Card status chip | "Ready" | `exam-ready` |
| Question screen, under the title | "First time" (or nothing) | phase `new` (no "NEW" label) |
| Image editor, picture name | "Describe the picture (read aloud to blind users)" | occlusion `title` (was "Name for screen readers") |
| Exam prep button | "Save exam date" | (was "Save exam") |
