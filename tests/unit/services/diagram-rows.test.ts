import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { NoteId, TopicId } from '#lib/db/schemas/common.ts';
import { Logger } from '#lib/log/logger.ts';
import { DiagramService } from '#lib/services/diagram-service.ts';
import {
	draftFromText,
	previewDraft,
	textFromDraft,
	type DiagramDraft
} from '#lib/services/figure-edit.ts';
import { NoteRegenWriter } from '#lib/services/note-regen.ts';
import { setupCardEnv, type CardEnv } from './card-list-fixtures.ts';

/**
 * UX pass 2f: the diagram rows editor's save path and its Text view. Rows keep node IDs, so a
 * rename keeps its cards; the Text view round-trips the rows.
 *
 * @see UX_FIX_PASS B10; Decisions log "UX pass Q13", "UX pass 2f diagram rows"
 */

const REPLY = `@deck Storage
@diagram stack DBMS layers
Query processor
Storage manager
Disk storage
@diagram flow Query processing
SQL query -> Parser : parsed into
Parser -> Optimizer
@end`;

let env: CardEnv;
let diagrams: DiagramService;

beforeEach(async () => {
	env = await setupCardEnv();
	const logger = new Logger({ sink: { append: async () => {} }, clock: () => 1 });
	diagrams = new DiagramService(
		env.store,
		new NoteRegenWriter(env.store, env.replay, logger),
		randomUUID,
		logger
	);
	await env.importText(REPLY, []);
});

async function diagramNamed(name: string): Promise<NoteId> {
	const found = (await env.notes()).find(
		(note) => note.type === 'diagram' && note.payload.name === name
	);
	if (!found) throw new Error(`no diagram ${name}`);
	return found.id;
}

async function draftOf(noteId: NoteId): Promise<DiagramDraft> {
	const doc = await diagrams.load(noteId);
	if (!doc) throw new Error('no doc');
	return doc.draft;
}

const cardIds = async (noteId: NoteId) =>
	(await env.store.cards.listByNote(noteId)).map((c) => c.id).sort();

describe('DiagramService.saveDraft', () => {
	it('loads the diagram as rows keyed by node and arrow IDs', async () => {
		const draft = await draftOf(await diagramNamed('Query processing'));
		expect(draft.kind).toBe('flow');
		expect(draft.boxes.map((b) => b.label)).toEqual(['SQL query', 'Parser', 'Optimizer']);
		expect(draft.boxes.every((b) => b.id === b.key)).toBe(true);
		expect(draft.arrows.map((a) => a.label)).toEqual(['parsed into', '']);
	});

	it('renaming a row keeps every card, and the new name and description are stored', async () => {
		const noteId = await diagramNamed('DBMS layers');
		const before = await cardIds(noteId);
		const draft = await draftOf(noteId);
		draft.boxes[2] = { ...draft.boxes[2]!, label: 'Disk', role: 'keeps the pages' };
		const saved = await diagrams.saveDraft(noteId, draft);
		expect(saved.ok).toBe(true);
		expect(await cardIds(noteId)).toEqual(before);
		const after = await draftOf(noteId);
		expect(after.boxes[2]).toMatchObject({
			key: draft.boxes[2]!.key,
			label: 'Disk',
			role: 'keeps the pages'
		});
	});

	it('removing a box and its arrow drops only their cards', async () => {
		const noteId = await diagramNamed('Query processing');
		const before = await env.store.cards.listByNote(noteId);
		const draft = await draftOf(noteId);
		const optimizer = draft.boxes.find((b) => b.label === 'Optimizer')!;
		draft.boxes = draft.boxes.filter((b) => b !== optimizer);
		draft.arrows = draft.arrows.filter((a) => a.to !== optimizer.key);
		expect((await diagrams.saveDraft(noteId, draft)).ok).toBe(true);
		const after = await env.store.cards.listByNote(noteId);
		const gone = before.filter((c) => !after.some((a) => a.id === c.id));
		// the Optimizer node and its arrow
		expect(gone.map((c) => c.variant.split(':')[0]).sort()).toEqual(['edge', 'node']);
		expect(after.every((c) => before.some((b) => b.id === c.id))).toBe(true);
	});

	it('a draft with problems saves nothing and names them', async () => {
		const noteId = await diagramNamed('DBMS layers');
		const draft = await draftOf(noteId);
		draft.boxes[1] = { ...draft.boxes[1]!, label: '  ' };
		const saved = await diagrams.saveDraft(noteId, draft);
		expect(saved).toEqual({
			ok: false,
			error: {
				message: 'Give this layer a name.',
				lines: [],
				problems: [{ key: draft.boxes[1]!.key, field: 'label', message: 'Give this layer a name.' }]
			}
		});
		expect((await draftOf(noteId)).boxes[1]?.label).toBe('Storage manager');
	});

	it('creates a new diagram from rows, with its cards', async () => {
		const topicId = (await env.topicIds())[0] as TopicId;
		const created = await diagrams.createFromDraft(topicId, null, {
			name: 'Handshake',
			draft: {
				kind: 'flow',
				boxes: [
					{ key: 'a', label: 'Client', role: 'starts it' },
					{ key: 'b', label: 'Server', role: '' }
				],
				arrows: [{ key: 'x', from: 'a', to: 'b', label: 'SYN' }]
			}
		});
		if (!created.ok) throw new Error(created.error.message);
		const draft = await draftOf(created.value);
		expect(draft.boxes.map((b) => [b.label, b.role])).toEqual([
			['Client', 'starts it'],
			['Server', '']
		]);
		expect(await cardIds(created.value)).not.toHaveLength(0);
		const unnamed = await diagrams.createFromDraft(topicId, null, { name: ' ', draft });
		expect(unnamed.ok).toBe(false);
	});
});

describe('the Text view (figure-edit)', () => {
	it('writes the rows as text and reads them back with the same keys and IDs', async () => {
		const draft = await draftOf(await diagramNamed('Query processing'));
		draft.boxes[0] = { ...draft.boxes[0]!, role: 'typed by the user' };
		const text = textFromDraft(draft);
		expect(text).toBe('SQL query -> Parser : parsed into\nParser -> Optimizer');
		const back = draftFromText(draft, text, () => 'never');
		expect(back.draft).toEqual(draft); // the flow description survives the text it can't show
	});

	it('a new name in the text is a new row; a dropped one is gone; bad lines give errors', async () => {
		const draft = await draftOf(await diagramNamed('DBMS layers'));
		const back = draftFromText(
			draft,
			'Query processor\nBuffer :: caches pages\nDisk storage',
			() => 'k-new'
		);
		expect(back.draft?.boxes.map((b) => [b.key, b.label, b.role])).toEqual([
			[draft.boxes[0]!.key, 'Query processor', ''],
			['k-new', 'Buffer', 'caches pages'],
			[draft.boxes[2]!.key, 'Disk storage', '']
		]);
		expect(back.draft?.boxes[1]?.id).toBeUndefined();
		expect(draftFromText(draft, 'Only one', () => 'x')).toMatchObject({ draft: null });
	});

	it('previews only what can be drawn: unnamed rows and loose arrows are left out', () => {
		const preview = previewDraft({
			kind: 'flow',
			boxes: [
				{ key: 'a', label: 'A', role: '' },
				{ key: 'b', label: '', role: '' },
				{ key: 'c', label: 'C', role: '' }
			],
			arrows: [
				{ key: 'x', from: 'a', to: 'c', label: '' },
				{ key: 'y', from: 'a', to: 'b', label: '' }
			]
		});
		expect(preview.nodes.map((n) => n.id)).toEqual(['a', 'c']);
		expect(preview.edges.map((e) => e.id)).toEqual(['x']);
		expect(preview.layout).not.toBeNull();
	});
});
