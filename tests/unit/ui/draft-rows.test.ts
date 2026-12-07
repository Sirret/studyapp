import { describe, expect, it } from 'vitest';
import {
	addArrow,
	addBox,
	boxChoices,
	emptyDraft,
	moveBox,
	NO_NAME_YET,
	problemAt,
	removeArrow,
	removeBox,
	withKind
} from '#lib/ui/figures/draft-rows.ts';
import type { DiagramDraft } from '#lib/services/figure-edit.ts';

/** UX pass 2f: the diagram rows editor's row operations (UX_FIX_PASS B10, Decisions "UX pass Q13"). */

const keys = () => {
	let n = 0;
	return () => `k${(n += 1)}`;
};

const flow = (): DiagramDraft => ({
	kind: 'flow',
	boxes: [
		{ key: 'a', id: 'id-a', label: 'Client', role: '' },
		{ key: 'b', id: 'id-b', label: 'Server', role: 'answers' },
		{ key: 'c', label: ' ', role: '' }
	],
	arrows: [
		{ key: 'x', from: 'a', to: 'b', label: 'request' },
		{ key: 'y', from: 'b', to: 'c', label: '' }
	]
});

describe('draft rows', () => {
	it('starts a stack with two empty layers, a flow with two boxes joined by an arrow', () => {
		expect(emptyDraft('stack', keys())).toEqual({
			kind: 'stack',
			boxes: [
				{ key: 'k1', label: '', role: '' },
				{ key: 'k2', label: '', role: '' }
			],
			arrows: []
		});
		expect(emptyDraft('flow', keys()).arrows).toEqual([
			{ key: 'k3', from: 'k1', to: 'k2', label: '' }
		]);
	});

	it('keeps the rows when the kind changes; a stack drops the arrows', () => {
		const stack = withKind(flow(), 'stack', keys());
		expect(stack.kind).toBe('stack');
		expect(stack.boxes).toEqual(flow().boxes);
		expect(stack.arrows).toEqual([]);
		expect(withKind(flow(), 'flow', keys()).arrows).toEqual(flow().arrows);
	});

	it('gives a flow made from a stack one empty arrow row to start from', () => {
		const back = withKind(withKind(flow(), 'stack', keys()), 'flow', keys());
		expect(back.arrows).toEqual([{ key: 'k1', from: '', to: '', label: '' }]);
	});

	it('adds an empty row or arrow at the end, never changing its input', () => {
		const draft = flow();
		expect(addBox(draft, 'n').boxes.at(-1)).toEqual({ key: 'n', label: '', role: '' });
		expect(addArrow(draft, 'm').arrows.at(-1)).toEqual({ key: 'm', from: '', to: '', label: '' });
		expect(draft).toEqual(flow());
	});

	it('removing a box removes the arrows at either end of it', () => {
		const draft = removeBox(flow(), 'b');
		expect(draft.boxes.map((b) => b.key)).toEqual(['a', 'c']);
		expect(draft.arrows).toEqual([]);
		expect(removeArrow(flow(), 'x').arrows.map((a) => a.key)).toEqual(['y']);
	});

	it('moves a row up or down, keeping its ID; at the ends nothing changes', () => {
		expect(moveBox(flow(), 'b', -1).boxes.map((b) => b.key)).toEqual(['b', 'a', 'c']);
		expect(moveBox(flow(), 'b', 1).boxes[2]).toEqual(flow().boxes[1]);
		expect(moveBox(flow(), 'a', -1)).toEqual(flow());
		expect(moveBox(flow(), 'c', 1)).toEqual(flow());
	});

	it('lists every box for an arrow’s ends, an unnamed one by a placeholder', () => {
		expect(boxChoices(flow())).toEqual([
			{ value: '', label: 'Choose…' },
			{ value: 'a', label: 'Client' },
			{ value: 'b', label: 'Server' },
			{ value: 'c', label: NO_NAME_YET }
		]);
	});

	it('finds the problem for one row’s field', () => {
		const problems = [
			{ key: 'a', field: 'label' as const, message: 'Give this box a name.' },
			{ key: 'x', field: 'to' as const, message: 'Choose where this arrow ends.' }
		];
		expect(problemAt(problems, 'x', 'to')).toBe('Choose where this arrow ends.');
		expect(problemAt(problems, 'x', 'from')).toBeNull();
	});
});
