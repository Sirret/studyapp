/**
 * The diagram rows editor's row operations (UX_FIX_PASS B10; Decisions log "UX pass Q13"): pure,
 * each returns a new draft. Keys come from the caller, so tests stay deterministic.
 */
import type { DiagramDraft, DraftProblem } from '#lib/services/figure-edit.ts';

type Kind = DiagramDraft['kind'];

/** A new diagram's rows: two empty layers, or two empty boxes joined by one arrow. */
export function emptyDraft(kind: Kind, newKey: () => string): DiagramDraft {
	const boxes = [newKey(), newKey()].map((key) => ({ key, label: '', role: '' }));
	if (kind === 'stack') return { kind, boxes, arrows: [] };
	const [from, to] = boxes.map((b) => b.key);
	return { kind, boxes, arrows: [{ key: newKey(), from: from ?? '', to: to ?? '', label: '' }] };
}

/**
 * The draft as the other kind: the rows' names and descriptions stay; a stack has no arrows, and
 * a flow with none gets one empty arrow row to start from.
 */
export function withKind(draft: DiagramDraft, kind: Kind, newKey: () => string): DiagramDraft {
	if (kind === 'stack') return { kind, boxes: draft.boxes, arrows: [] };
	const arrows = draft.arrows.length > 0 ? draft.arrows : addArrow(draft, newKey()).arrows;
	return { kind, boxes: draft.boxes, arrows };
}

/** Adds an empty layer or box at the end. */
export function addBox(draft: DiagramDraft, key: string): DiagramDraft {
	return { ...draft, boxes: [...draft.boxes, { key, label: '', role: '' }] };
}

/** Removes a layer or box, and the arrows that start or end at it. */
export function removeBox(draft: DiagramDraft, key: string): DiagramDraft {
	return {
		...draft,
		boxes: draft.boxes.filter((b) => b.key !== key),
		arrows: draft.arrows.filter((a) => a.from !== key && a.to !== key)
	};
}

/** Moves a row one place up (-1) or down (1); at either end nothing changes. */
export function moveBox(draft: DiagramDraft, key: string, by: -1 | 1): DiagramDraft {
	const at = draft.boxes.findIndex((b) => b.key === key);
	const to = at + by;
	if (at < 0 || to < 0 || to >= draft.boxes.length) return draft;
	const boxes = [...draft.boxes];
	const [moved] = boxes.splice(at, 1);
	if (moved) boxes.splice(to, 0, moved);
	return { ...draft, boxes };
}

/** Adds an arrow with no ends chosen yet. */
export function addArrow(draft: DiagramDraft, key: string): DiagramDraft {
	return { ...draft, arrows: [...draft.arrows, { key, from: '', to: '', label: '' }] };
}

/** Removes one arrow. */
export function removeArrow(draft: DiagramDraft, key: string): DiagramDraft {
	return { ...draft, arrows: draft.arrows.filter((a) => a.key !== key) };
}

/** A box's name as an arrow's From/To list shows it. */
export const NO_NAME_YET = '(no name yet)';

/**
 * The From/To choices: an empty "Choose…" first (short, to fit a half-width list at 360 px),
 * then every box in row order.
 */
export function boxChoices(draft: DiagramDraft): { value: string; label: string }[] {
	return [
		{ value: '', label: 'Choose…' },
		...draft.boxes.map((b) => ({ value: b.key, label: b.label.trim() || NO_NAME_YET }))
	];
}

/** The problem to show next to one row's field, if any. */
export function problemAt(
	problems: readonly DraftProblem[],
	key: string,
	field: DraftProblem['field']
): string | null {
	return problems.find((p) => p.key === key && p.field === field)?.message ?? null;
}
