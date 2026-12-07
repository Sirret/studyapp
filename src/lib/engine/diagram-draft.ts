import { DIAGRAM_MIN_STACK_LAYERS } from '#lib/config/defaults.ts';
import type { Result } from '#lib/util/result.ts';
import { keptFields, matchEdges, nodeKey, type DiagramStructure } from './diagram-edit.ts';
import type { TraceEntry, Traced } from './trace.ts';

/**
 * One row of the diagram rows editor: a stack layer or a flow box. `key` names the row in the
 * editor (its node ID while it has one); `id` is the stored node ID it keeps, absent for a new
 * row. `role` is the description ('' for none).
 */
export interface DraftBox {
	key: string;
	id?: string;
	label: string;
	role: string;
}

/** One arrow row of a flow: `from` and `to` are box keys ('' until chosen); `label` may be ''. */
export interface DraftArrow {
	key: string;
	from: string;
	to: string;
	label: string;
}

/**
 * A diagram as the rows editor holds it. A stack's boxes are its layers, top first; its arrows
 * are ignored.
 *
 * @see UX_FIX_PASS B10; Decisions log "UX pass Q13"
 */
export interface DiagramDraft {
	kind: DiagramStructure['kind'];
	boxes: DraftBox[];
	arrows: DraftArrow[];
}

/** Which part of a row is wrong; `rows` is the diagram as a whole (then `key` is null). */
export type DraftField = 'label' | 'from' | 'to' | 'rows';

/** Something that stops a draft from saving, tied to its row. */
export interface DraftProblem {
	key: string | null;
	field: DraftField;
	message: string;
}

/** The rows of a stored diagram: every row keeps its node or arrow ID as key and `id`. */
export function draftFromDiagram(
	diagram: Pick<DiagramStructure, 'kind' | 'nodes' | 'edges'>
): DiagramDraft {
	return {
		kind: diagram.kind,
		boxes: diagram.nodes.map((n) => ({ key: n.id, id: n.id, label: n.label, role: n.role ?? '' })),
		arrows:
			diagram.kind === 'flow'
				? diagram.edges.map((e) => ({ key: e.id, from: e.from, to: e.to, label: e.label ?? '' }))
				: []
	};
}

function boxProblems(draft: DiagramDraft): DraftProblem[] {
	const thing = draft.kind === 'stack' ? 'layer' : 'box';
	const seen = new Set<string>();
	return draft.boxes.flatMap((box) => {
		const label = box.label.trim();
		if (label === '')
			return [{ key: box.key, field: 'label', message: `Give this ${thing} a name.` }];
		const key = nodeKey(label);
		if (seen.has(key)) {
			return [
				{ key: box.key, field: 'label', message: `Another ${thing} is already called "${label}".` }
			];
		}
		seen.add(key);
		return [];
	});
}

function flowProblems(draft: DiagramDraft): DraftProblem[] {
	const keys = new Set(draft.boxes.map((b) => b.key));
	const problems: DraftProblem[] = draft.arrows.flatMap((arrow) => [
		...(keys.has(arrow.from)
			? []
			: [{ key: arrow.key, field: 'from' as const, message: 'Choose where this arrow starts.' }]),
		...(keys.has(arrow.to)
			? []
			: [{ key: arrow.key, field: 'to' as const, message: 'Choose where this arrow ends.' }])
	]);
	const joined = new Set(draft.arrows.flatMap((a) => [a.from, a.to]));
	for (const box of draft.boxes) {
		if (box.label.trim() !== '' && !joined.has(box.key)) {
			const message = `"${box.label.trim()}" has no arrow. Connect it or remove it.`;
			problems.push({ key: box.key, field: 'label', message });
		}
	}
	if (draft.arrows.length === 0) {
		problems.push({ key: null, field: 'rows', message: 'A flow needs at least one arrow.' });
	}
	return problems;
}

/**
 * What stops a draft from saving, in row order: a box with no name or the same name as an
 * earlier one (`nodeKey`, as import); a stack with fewer than `DIAGRAM_MIN_STACK_LAYERS` layers;
 * a flow arrow without both ends, a flow box no arrow touches (the text grammar can't hold it),
 * a flow with no arrow. Empty = the draft saves.
 *
 * @see UX_FIX_PASS B10; Decisions log "UX pass Q13", "UX pass 2f diagram rows"
 */
export function checkDraft(draft: DiagramDraft): DraftProblem[] {
	const problems = boxProblems(draft);
	if (draft.kind === 'flow') return [...problems, ...flowProblems(draft)];
	if (draft.boxes.length < DIAGRAM_MIN_STACK_LAYERS) {
		const message = `A stack needs at least ${DIAGRAM_MIN_STACK_LAYERS} layers.`;
		problems.push({ key: null, field: 'rows', message });
	}
	return problems;
}

/**
 * Node IDs for the draft's boxes, by row key: a box keeps its `id` when the previous diagram has
 * it (so a rename keeps its cards); a box without one takes the ID of an unclaimed previous node
 * with the same label (as a text edit would); any other box gets `newId()`.
 */
function claimIds(
	previous: DiagramStructure | null,
	boxes: readonly DraftBox[],
	newId: () => string,
	trace: TraceEntry[]
): Map<string, string> {
	const old = previous?.nodes ?? [];
	const ids = claimOwnIds(old, boxes);
	const claimed = new Set(ids.values());
	const byLabel = (label: string): string | undefined => {
		const key = nodeKey(label);
		const found = old.find((n) => !claimed.has(n.id) && nodeKey(n.label) === key);
		if (found) claimed.add(found.id);
		return found?.id;
	};
	for (const box of boxes) {
		if (!ids.has(box.key)) ids.set(box.key, byLabel(box.label) ?? newId());
	}
	for (const box of boxes) {
		const id = ids.get(box.key) ?? '';
		const rule = old.some((n) => n.id === id) ? 'diagram.node.kept' : 'diagram.node.new';
		trace.push({ rule, label: box.label.trim(), id });
	}
	return ids;
}

/** Row key → its own `id`, for the rows whose `id` the previous diagram has (first claim wins). */
function claimOwnIds(
	old: readonly DiagramStructure['nodes'][number][],
	boxes: readonly DraftBox[]
): Map<string, string> {
	const known = new Set(old.map((n) => n.id));
	const ids = new Map<string, string>();
	for (const box of boxes) {
		if (!box.id || !known.has(box.id)) continue;
		known.delete(box.id);
		ids.set(box.key, box.id);
	}
	return ids;
}

/**
 * The diagram a rows draft describes, keeping IDs so review history stays on the right cards
 * (CLAUDE.md rule 7): node IDs follow the rows (`claimIds`), so renaming a row keeps its ID;
 * nodes are in row order; arrows keep their ID by (from, to) as `mergeDiagram` does, so an arrow
 * moved to another box is a new arrow. Labels, roles and arrow labels are trimmed; empty ones are
 * left out. `name`, `layout` (kept nodes) and `sourceMediaId` come from `previous`, as
 * `mergeDiagram`. Refuses a draft `checkDraft` finds problems in.
 *
 * @see UX_FIX_PASS B10; Decisions log "UX pass Q13", "UX pass 2f diagram rows"
 */
export function buildFromDraft(
	previous: DiagramStructure | null,
	draft: DiagramDraft,
	name: string,
	newId: () => string
): Result<Traced<DiagramStructure>, DraftProblem[]> {
	const problems = checkDraft(draft);
	if (problems.length > 0) return { ok: false, error: problems };
	const trace: TraceEntry[] = [];
	const ids = claimIds(previous, draft.boxes, newId, trace);
	const idOf = (key: string): string => ids.get(key) ?? '';
	const nodes = draft.boxes.map((box) => {
		const role = box.role.trim();
		return { id: idOf(box.key), label: box.label.trim(), ...(role ? { role } : {}) };
	});
	const arrows =
		draft.kind === 'flow'
			? draft.arrows.map((a) => {
					const label = a.label.trim();
					return { from: idOf(a.from), to: idOf(a.to), ...(label ? { label } : {}) };
				})
			: [];
	const edges = matchEdges(previous?.edges ?? [], arrows, newId, trace);
	const kept = keptFields(previous, name, nodes);
	return { ok: true, value: { result: { kind: draft.kind, ...kept, nodes, edges }, trace } };
}
