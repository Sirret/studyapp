import { describe, expect, it } from 'vitest';
import { DIAGRAM_MIN_STACK_LAYERS } from '#lib/config/defaults.ts';
import {
	buildFromDraft,
	checkDraft,
	draftFromDiagram,
	type DiagramDraft
} from '#lib/engine/diagram-draft.ts';
import type { DiagramStructure } from '#lib/engine/diagram-edit.ts';
import { uuid } from './fixtures.ts';

/** Fresh IDs from a counter. */
function idSource(start = 0x9000) {
	let next = start;
	return () => uuid((next += 1));
}

const A = uuid(0x101);
const B = uuid(0x102);
const C = uuid(0x103);
const AB = uuid(0x201);
const BC = uuid(0x202);

const storedFlow = (): DiagramStructure => ({
	kind: 'flow',
	name: 'Request path',
	nodes: [
		{ id: A, label: 'Client' },
		{ id: B, label: 'Server', role: 'answers requests' },
		{ id: C, label: 'Database' }
	],
	edges: [
		{ id: AB, from: A, to: B, label: 'request' },
		{ id: BC, from: B, to: C }
	],
	layout: { [A]: { x: 1, y: 2 } }
});

const storedStack = (): DiagramStructure => ({
	kind: 'stack',
	name: 'OSI',
	nodes: [
		{ id: A, label: 'Application', role: 'what the user sees' },
		{ id: B, label: 'Transport' },
		{ id: C, label: 'Network' }
	],
	edges: []
});

function built(previous: DiagramStructure | null, draft: DiagramDraft, newId = idSource()) {
	const out = buildFromDraft(previous, draft, 'New name', newId);
	if (!out.ok) throw new Error(`unexpected problems: ${JSON.stringify(out.error)}`);
	return out.value.result;
}

describe('draftFromDiagram', () => {
	it('gives one row per node and arrow, keyed by their IDs, with empty strings for no text', () => {
		const draft = draftFromDiagram(storedFlow());
		expect(draft.kind).toBe('flow');
		expect(draft.boxes).toEqual([
			{ key: A, id: A, label: 'Client', role: '' },
			{ key: B, id: B, label: 'Server', role: 'answers requests' },
			{ key: C, id: C, label: 'Database', role: '' }
		]);
		expect(draft.arrows).toEqual([
			{ key: AB, from: A, to: B, label: 'request' },
			{ key: BC, from: B, to: C, label: '' }
		]);
	});

	it('round-trips: building the unchanged draft changes nothing and asks for no ID', () => {
		for (const stored of [storedFlow(), storedStack()]) {
			let asked = 0;
			const result = built(stored, draftFromDiagram(stored), () => `x${(asked += 1)}`);
			expect(asked).toBe(0);
			expect(result).toEqual({ ...stored, name: stored.name });
		}
	});
});

describe('buildFromDraft keeps IDs by row (UX pass Q13: renames keep IDs)', () => {
	it('keeps a renamed box’s ID, and every arrow’s', () => {
		const draft = draftFromDiagram(storedFlow());
		draft.boxes[1] = { ...draft.boxes[1]!, label: 'Web server' };
		const result = built(storedFlow(), draft);
		expect(result.nodes.map((n) => [n.id, n.label])).toEqual([
			[A, 'Client'],
			[B, 'Web server'],
			[C, 'Database']
		]);
		expect(result.edges.map((e) => e.id)).toEqual([AB, BC]);
	});

	it('keeps a stack layer’s ID through a rename, a reorder and a new description', () => {
		const draft = draftFromDiagram(storedStack());
		const [app, transport, network] = draft.boxes;
		draft.boxes = [
			{ ...network!, role: 'routes packets' },
			app!,
			{ ...transport!, label: 'Transport layer' }
		];
		const result = built(storedStack(), draft);
		expect(result.nodes).toEqual([
			{ id: C, label: 'Network', role: 'routes packets' },
			{ id: A, label: 'Application', role: 'what the user sees' },
			{ id: B, label: 'Transport layer' }
		]);
		expect(result.edges).toEqual([]);
	});

	it('gives a new row a new ID, unless a removed node had its label', () => {
		const draft = draftFromDiagram(storedStack());
		draft.boxes = [
			draft.boxes[0]!,
			{ key: 'new-1', label: 'Session', role: '' },
			{ key: 'new-2', label: 'network', role: '' }
		];
		const result = built(storedStack(), draft, idSource(0x9000));
		expect(result.nodes.map((n) => n.id)).toEqual([A, uuid(0x9001), C]);
	});

	it('does not hand out the same ID twice when two rows claim it', () => {
		const draft = draftFromDiagram(storedStack());
		draft.boxes.push({ key: 'copy', id: A, label: 'Physical', role: '' });
		const result = built(storedStack(), draft);
		expect(new Set(result.nodes.map((n) => n.id)).size).toBe(4);
		expect(result.nodes[0]!.id).toBe(A);
	});

	it('gives an arrow moved to another box a new ID; a label change keeps it', () => {
		const draft = draftFromDiagram(storedFlow());
		draft.arrows = [
			{ ...draft.arrows[0]!, label: 'GET' },
			{ ...draft.arrows[1]!, from: A }
		];
		const result = built(storedFlow(), draft, idSource(0x9000));
		expect(result.edges).toEqual([
			{ id: AB, from: A, to: B, label: 'GET' },
			{ id: uuid(0x9001), from: A, to: C }
		]);
	});

	it('stores a flow box’s description as its role, trimmed; an empty one is left out', () => {
		const draft = draftFromDiagram(storedFlow());
		draft.boxes[0] = { ...draft.boxes[0]!, role: '  sends requests ' };
		draft.boxes[1] = { ...draft.boxes[1]!, role: '   ' };
		const result = built(storedFlow(), draft);
		expect(result.nodes[0]).toEqual({ id: A, label: 'Client', role: 'sends requests' });
		expect(result.nodes[1]).toEqual({ id: B, label: 'Server' });
	});

	it('keeps the previous name and drops the layout of removed nodes', () => {
		const draft = draftFromDiagram(storedFlow());
		draft.boxes = draft.boxes.filter((b) => b.key !== A);
		draft.arrows = draft.arrows.filter((a) => a.from !== A);
		const result = built(storedFlow(), draft);
		expect(result.name).toBe('Request path');
		expect(result.layout).toBeUndefined();
	});

	it('with no previous diagram, every ID is new and the given name is used', () => {
		const draft: DiagramDraft = {
			kind: 'flow',
			boxes: [
				{ key: 'k1', label: ' In ', role: '' },
				{ key: 'k2', label: 'Out', role: '' }
			],
			arrows: [{ key: 'k3', from: 'k1', to: 'k2', label: '' }]
		};
		const result = built(null, draft, idSource(0x9000));
		expect(result).toEqual({
			kind: 'flow',
			name: 'New name',
			nodes: [
				{ id: uuid(0x9001), label: 'In' },
				{ id: uuid(0x9002), label: 'Out' }
			],
			edges: [{ id: uuid(0x9003), from: uuid(0x9001), to: uuid(0x9002) }]
		});
	});

	it('returns a trace naming kept and new nodes', () => {
		const draft = draftFromDiagram(storedStack());
		draft.boxes.push({ key: 'n', label: 'Physical', role: '' });
		const out = buildFromDraft(storedStack(), draft, '', idSource());
		if (!out.ok) throw new Error('unexpected problems');
		const rules = out.value.trace.map((t) => t.rule);
		expect(rules.filter((r) => r === 'diagram.node.kept')).toHaveLength(3);
		expect(rules.filter((r) => r === 'diagram.node.new')).toHaveLength(1);
	});
});

describe('checkDraft and refused drafts', () => {
	const stack = (labels: string[]): DiagramDraft => ({
		kind: 'stack',
		boxes: labels.map((label, i) => ({ key: `k${i}`, label, role: '' })),
		arrows: []
	});

	it('accepts a stored diagram as it is', () => {
		expect(checkDraft(draftFromDiagram(storedFlow()))).toEqual([]);
		expect(checkDraft(draftFromDiagram(storedStack()))).toEqual([]);
	});

	it('flags an empty name and a repeated one (ignoring case and spaces), on their rows', () => {
		expect(checkDraft(stack(['Data base', ' ', 'database']))).toEqual([
			{ key: 'k1', field: 'label', message: 'Give this layer a name.' },
			{ key: 'k2', field: 'label', message: 'Another layer is already called "database".' }
		]);
	});

	it('needs the minimum number of layers in a stack', () => {
		const problems = checkDraft(stack(['Only']));
		expect(DIAGRAM_MIN_STACK_LAYERS).toBe(2);
		expect(problems).toEqual([
			{ key: null, field: 'rows', message: 'A stack needs at least 2 layers.' }
		]);
	});

	it('flags a flow arrow without both ends, a box with no arrow, and a flow with no arrow', () => {
		const draft: DiagramDraft = {
			kind: 'flow',
			boxes: [
				{ key: 'a', label: 'A', role: '' },
				{ key: 'b', label: 'B', role: '' },
				{ key: 'c', label: 'Lonely', role: '' }
			],
			arrows: [
				{ key: 'x', from: 'a', to: '', label: '' },
				{ key: 'y', from: 'gone', to: 'b', label: '' }
			]
		};
		expect(checkDraft(draft)).toEqual([
			{ key: 'x', field: 'to', message: 'Choose where this arrow ends.' },
			{ key: 'y', field: 'from', message: 'Choose where this arrow starts.' },
			{ key: 'c', field: 'label', message: '"Lonely" has no arrow. Connect it or remove it.' }
		]);
		expect(checkDraft({ kind: 'flow', boxes: [], arrows: [] })).toEqual([
			{ key: null, field: 'rows', message: 'A flow needs at least one arrow.' }
		]);
	});

	it('refuses to build a draft with problems, asking for no ID', () => {
		let asked = 0;
		const out = buildFromDraft(storedStack(), stack(['One']), 'x', () => `n${(asked += 1)}`);
		expect(out.ok).toBe(false);
		expect(asked).toBe(0);
	});
});
