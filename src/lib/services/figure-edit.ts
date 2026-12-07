/**
 * The pure parts of the figure editors, for the UI (which may not import the engine or the
 * import grammar): the occlusion box helpers, the diagram preview, and the figure types. Nothing
 * here touches the database, so the style guide can use it too; the saving services live in
 * `figure-wiring.ts`.
 *
 * @see BUILD_PLAN §7, §15.1 (import direction)
 */
import type { DiagramDraft } from '#lib/engine/diagram-draft.ts';
import type { DiagramStructure } from '#lib/engine/diagram-edit.ts';
import { mergeDiagram, nodeKey } from '#lib/engine/diagram-edit.ts';
import { layoutDiagram, type DiagramLayout } from '#lib/engine/diagram-layout.ts';
import {
	formatDiagram,
	parseDiagramText,
	type DiagramTextError
} from '#lib/import/diagram-parser.ts';

export {
	checkDraft,
	type DiagramDraft,
	type DraftArrow,
	type DraftBox,
	type DraftField,
	type DraftProblem
} from '#lib/engine/diagram-draft.ts';

export {
	addBox,
	clampBox,
	moveBox,
	placeLabel,
	removeBox,
	resizeBox,
	type OcclusionBox,
	type OcclusionBoxes
} from '#lib/engine/occlusion-edit.ts';
export type {
	ConnectSpec,
	DiagramFigure,
	Figure,
	FigureBox,
	OcclusionFigure,
	PlaceSpec
} from '#lib/engine/exercise-spec.ts';
export type { Point, RenderedSize } from '#lib/engine/grading-shapes.ts';
export type { DiagramLayout, DiagramTextError };

/** A diagram's kind: a stack of layers or a flow of arrows. */
export type DiagramKind = DiagramStructure['kind'];

/** The diagram as the editor draws it: structure and layout (null = too big to draw). */
export interface DiagramPreview {
	errors: DiagramTextError[];
	nodes: { id: string; label: string; role?: string }[];
	edges: { id: string; from: string; to: string; label?: string }[];
	layout: DiagramLayout | null;
}

/**
 * What `text` would draw, writing nothing. Preview IDs are throwaway (`p1`, `p2`…), so the same
 * text always previews the same way.
 *
 * @see BUILD_PLAN §7.2; Decisions log "Phase 6 Q4"
 */
export function previewDiagram(kind: DiagramKind, text: string): DiagramPreview {
	const { parsed, errors } = parseDiagramText(kind, text);
	if (!parsed) return { errors, nodes: [], edges: [], layout: null };
	let next = 0;
	const { result } = mergeDiagram(null, parsed, '', () => `p${(next += 1)}`);
	return { errors, nodes: result.nodes, edges: result.edges, layout: layoutDiagram(result).result };
}

type DrawnDiagram = Pick<DiagramStructure, 'kind' | 'nodes' | 'edges'>;

/**
 * The part of a draft that can be drawn or written as text, with row keys as IDs: boxes with a
 * name (the first of a repeated name), and a flow's arrows whose two ends are such boxes.
 */
function drawable(draft: DiagramDraft): DrawnDiagram {
	const seen = new Set<string>();
	const nodes = draft.boxes.flatMap((box) => {
		const label = box.label.trim();
		const key = nodeKey(label);
		if (label === '' || seen.has(key)) return [];
		seen.add(key);
		const role = box.role.trim();
		return [{ id: box.key, label, ...(role ? { role } : {}) }];
	});
	const drawn = new Set(nodes.map((n) => n.id));
	const edges =
		draft.kind === 'flow'
			? draft.arrows.flatMap((a) => {
					if (!drawn.has(a.from) || !drawn.has(a.to)) return [];
					const label = a.label.trim();
					return [{ id: a.key, from: a.from, to: a.to, ...(label ? { label } : {}) }];
				})
			: [];
	return { kind: draft.kind, nodes, edges };
}

/**
 * What the rows draw now, writing nothing; IDs are the row keys. Rows that can't be drawn yet
 * (no name, an arrow without both ends) are left out; `checkDraft` says what they need.
 *
 * @see UX_FIX_PASS B10
 */
export function previewDraft(draft: DiagramDraft): DiagramPreview {
	const { kind, nodes, edges } = drawable(draft);
	const layout = layoutDiagram({ kind, nodes, edges }).result;
	return { errors: [], nodes, edges, layout };
}

/** The rows as the Text view's text (the import grammar); a flow's descriptions are not shown. */
export function textFromDraft(draft: DiagramDraft): string {
	return formatDiagram(drawable(draft));
}

/**
 * Reads the Text view back into rows. A line naming the same box as a row (by `nodeKey`, as a
 * text save) keeps that row's key, stored ID and (for a flow, whose text has no descriptions)
 * description; a new name is a new row keyed by `newKey()`. Unreadable text gives
 * `draft: null` and the lines' errors.
 *
 * @see UX_FIX_PASS B10; Decisions log "UX pass 2f diagram rows"
 */
export function draftFromText(
	current: DiagramDraft,
	text: string,
	newKey: () => string
): { draft: DiagramDraft | null; errors: DiagramTextError[] } {
	const { parsed, errors } = parseDiagramText(current.kind, text);
	if (!parsed) return { draft: null, errors };
	const rows = new Map(current.boxes.map((box) => [box.key, box]));
	const { result } = mergeDiagram({ ...drawable(current), name: '' }, parsed, '', newKey);
	const boxes = result.nodes.map((n) => {
		const id = rows.get(n.id)?.id;
		return { key: n.id, ...(id ? { id } : {}), label: n.label, role: n.role ?? '' };
	});
	const arrows = result.edges.map((e) => ({
		key: e.id,
		from: e.from,
		to: e.to,
		label: e.label ?? ''
	}));
	return { draft: { kind: current.kind, boxes, arrows }, errors };
}
