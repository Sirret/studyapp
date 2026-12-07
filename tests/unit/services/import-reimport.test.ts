import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CardId, TopicId } from '#lib/db/schemas/common.ts';
import type { ImportPreview, TopicChoice } from '#lib/services/import-service.ts';
import { setupCardEnv, type CardEnv } from './card-list-fixtures.ts';

const MAP = '@map Networks\n';
const OSI =
	'@topic osi OSI | from: Lecture I\n@section One\n@read\nHubs repeat bits.\n@fact\nhub :: repeats bits\n';
const TCP =
	'@topic tcp TCP | from: Lecture II\n@section Two\n@read\nTCP is reliable.\n@fact\nTCP :: reliable\n';

/** @see Decisions log "UX pass Q7", "UX pass Q8", "UX pass 2e import"; PROMPTS "Topic merging on re-import" */
describe('ImportService re-import choice', () => {
	let env: CardEnv;

	beforeEach(async () => {
		env = await setupCardEnv();
	});

	afterEach(async () => {
		await env.db.delete();
	});

	async function snapshot() {
		const topics = await env.store.topics.listByCourse(env.courseId);
		const notes = await env.notes();
		const cards = await env.store.cards.listByCourse(env.courseId);
		const events = await env.events.list();
		const course = await env.store.courses.get(env.courseId);
		return {
			topics: topics.map((t) => t.id),
			notes: notes.map((n) => n.id),
			cards: cards.map((c) => c.id),
			events: events.map((e) => e.id),
			lastImport: course?.lastImport
		};
	}

	async function previewOf(text: string): Promise<ImportPreview> {
		return env.importer.preview(env.courseId, text, []);
	}

	async function commitWith(preview: ImportPreview, choices: Map<string, TopicChoice>) {
		return env.importer.commit(env.courseId, preview, new Map(), undefined, choices);
	}

	async function topicByName(name: string) {
		const topics = await env.store.topics.listByCourse(env.courseId);
		return topics.find((t) => t.name === name);
	}

	describe('preview', () => {
		beforeEach(async () => {
			await env.importText(`${MAP}${OSI}${TCP}@end`);
		});

		it('a topic overlapping one old topic reports it as match and existing (lectures by value)', async () => {
			const preview = await previewOf(
				`${MAP}@topic basics Basics | from: Lecture 1\n@fact\nx :: y\n@end`
			);
			const osi = await topicByName('OSI');
			expect(preview.topics[0]?.matches.map((t) => t.id)).toEqual([osi?.id]);
			expect(preview.topics[0]?.existing?.id).toBe(osi?.id);
		});

		it('a topic overlapping several old topics reports all candidates in course order and preselects none', async () => {
			const preview = await previewOf(
				`${MAP}@topic basics Basics | from: Lecture 2, Lecture 1\n@fact\nx :: y\n@end`
			);
			const osi = await topicByName('OSI');
			const tcp = await topicByName('TCP');
			expect(preview.topics[0]?.matches.map((t) => t.id)).toEqual([osi?.id, tcp?.id]);
			expect(preview.topics[0]?.existing).toBeUndefined();
		});

		it('the same key reports only its own topic even when a lecture is shared with another', async () => {
			const preview = await previewOf(
				`${MAP}@topic osi OSI again | from: Lecture II\n@fact\nx :: y\n@end`
			);
			const osi = await topicByName('OSI');
			expect(preview.topics[0]?.matches.map((t) => t.id)).toEqual([osi?.id]);
		});

		it('with no overlap there are no matches and nothing existing', async () => {
			const preview = await previewOf(
				`${MAP}@topic nat NAT | from: Lecture 9\n@fact\nx :: y\n@end`
			);
			expect(preview.topics[0]?.matches).toEqual([]);
			expect(preview.topics[0]?.existing).toBeUndefined();
		});

		it('a deck with the same name as an old topic matches it', async () => {
			const preview = await previewOf('@deck TCP\n@fact\nx :: y');
			const tcp = await topicByName('TCP');
			expect(preview.topics[0]?.matches.map((t) => t.id)).toEqual([tcp?.id]);
		});
	});

	describe('commit: update (one overlap)', () => {
		const SECOND = `${MAP}@topic basics Basics | from: Lecture 1\n@section Extra\n@read\nBridges.\n@fact\nhub :: repeats bits\nbridge :: joins segments\n@end`;

		it('keeps every card ID and review event and adds only the new notes to the old topic', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const hub = await env.noteWith('hub');
			const [card] = await env.store.cards.listByNote(hub.id);
			await env.answer(card?.id as CardId);
			const before = await snapshot();
			const osi = await topicByName('OSI');

			const preview = await previewOf(SECOND);
			const result = await commitWith(
				preview,
				new Map([['Basics', { kind: 'update', topicId: osi?.id as TopicId }]])
			);
			expect(result.ok).toBe(true);

			const after = await snapshot();
			expect(after.topics).toEqual(before.topics);
			for (const id of before.cards) expect(after.cards).toContain(id);
			for (const id of before.notes) expect(after.notes).toContain(id);
			expect(after.events).toEqual(before.events);
			expect(after.notes.length).toBe(before.notes.length + 1);
			expect(after.cards.length).toBeGreaterThan(before.cards.length);
			const bridge = await env.noteWith('bridge');
			expect(bridge.topicId).toBe(osi?.id);
		});

		it('is what commit does by default for a single overlap (the preselected choice)', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const before = await snapshot();
			const result = await commitWith(await previewOf(SECOND), new Map());
			expect(result.ok).toBe(true);
			const after = await snapshot();
			expect(after.topics).toEqual(before.topics);
			expect((await env.noteWith('bridge')).topicId).toBe(before.topics[0]);
		});

		it('accepts an update choice for a key match too', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const osi = await topicByName('OSI');
			const text = `${MAP}@topic osi OSI | from: Lecture I\n@fact\nrouter :: forwards packets\n@end`;
			const result = await commitWith(
				await previewOf(text),
				new Map([['OSI', { kind: 'update', topicId: osi?.id as TopicId }]])
			);
			expect(result.ok).toBe(true);
			expect((await env.store.topics.listByCourse(env.courseId)).length).toBe(1);
			expect((await env.noteWith('router')).topicId).toBe(osi?.id);
		});
	});

	describe('commit: several overlaps', () => {
		const BOTH = `${MAP}@topic basics Basics | from: Lecture 1, Lecture 2\n@fact\nbridge :: joins segments\n@end`;

		beforeEach(async () => {
			await env.importText(`${MAP}${OSI}${TCP}@end`);
		});

		it('refuses a commit with no choice and writes nothing', async () => {
			const before = await snapshot();
			const result = await commitWith(await previewOf(BOTH), new Map());
			expect(result.ok).toBe(false);
			expect(await snapshot()).toEqual(before);
		});

		it('refuses a choice naming a topic outside its matches and writes nothing', async () => {
			const stray = `${MAP}@topic nat NAT | from: Lecture III\n@fact\nnat :: translates\n@end`;
			await env.importText(stray);
			const nat = await topicByName('NAT');
			const before = await snapshot();
			const result = await commitWith(
				await previewOf(BOTH),
				new Map([['Basics', { kind: 'update', topicId: nat?.id as TopicId }]])
			);
			expect(result.ok).toBe(false);
			expect(await snapshot()).toEqual(before);
		});

		it('refuses an outside choice even when there is only one match', async () => {
			const before = await snapshot();
			const tcp = await topicByName('TCP');
			const text = `${MAP}@topic basics Basics | from: Lecture 1\n@fact\nbridge :: joins segments\n@end`;
			const result = await commitWith(
				await previewOf(text),
				new Map([['Basics', { kind: 'update', topicId: tcp?.id as TopicId }]])
			);
			expect(result.ok).toBe(false);
			expect(await snapshot()).toEqual(before);
		});

		it('accepts a pick of one of the matches and adds the notes there', async () => {
			const tcp = await topicByName('TCP');
			const before = await snapshot();
			const result = await commitWith(
				await previewOf(BOTH),
				new Map([['Basics', { kind: 'update', topicId: tcp?.id as TopicId }]])
			);
			expect(result.ok).toBe(true);
			const after = await snapshot();
			expect(after.topics).toEqual(before.topics);
			expect((await env.noteWith('bridge')).topicId).toBe(tcp?.id);
		});

		it('accepts "new topic" as the pick', async () => {
			const before = await snapshot();
			const result = await commitWith(
				await previewOf(BOTH),
				new Map([['Basics', { kind: 'new' }]])
			);
			expect(result.ok).toBe(true);
			expect((await snapshot()).topics.length).toBe(before.topics.length + 1);
		});
	});

	describe('commit: new topic', () => {
		it('creates a new topic, merges nothing into the old one, and still skips course-wide duplicates', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const osi = await topicByName('OSI');
			const before = await snapshot();
			const text = `${MAP}@topic basics Basics | from: Lecture 1\n@fact\nhub :: repeats bits\nbridge :: joins segments\n@end`;

			const preview = await previewOf(text);
			const result = await commitWith(preview, new Map([['Basics', { kind: 'new' }]]));
			expect(result.ok).toBe(true);

			const after = await snapshot();
			expect(after.topics.length).toBe(before.topics.length + 1);
			const basics = await topicByName('Basics');
			expect(basics?.id).not.toBe(osi?.id);
			expect(await env.store.notes.listByTopic(osi?.id as TopicId)).toHaveLength(
				before.notes.length
			);
			// the duplicate "hub" note is skipped; only "bridge" is new, and it lives in the new topic
			expect(after.notes.length).toBe(before.notes.length + 1);
			expect((await env.noteWith('bridge')).topicId).toBe(basics?.id);
			for (const id of before.cards) expect(after.cards).toContain(id);
		});

		it('a topic with no overlap becomes a new topic by default', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const before = await snapshot();
			const text = `${MAP}@topic nat NAT | from: Lecture 9\n@fact\nnat :: translates\n@end`;
			const result = await commitWith(await previewOf(text), new Map());
			expect(result.ok).toBe(true);
			expect((await snapshot()).topics.length).toBe(before.topics.length + 1);
		});

		it('never duplicates a note across topics, whichever choice is made', async () => {
			await env.importText(`${MAP}${OSI}@end`);
			const text = `${MAP}@topic basics Basics | from: Lecture 1\n@fact\nhub :: repeats bits\n@end`;
			const result = await commitWith(
				await previewOf(text),
				new Map([['Basics', { kind: 'new' }]])
			);
			expect(result.ok).toBe(true);
			const hubs = (await env.notes()).filter((n) => JSON.stringify(n.payload).includes('hub'));
			expect(hubs).toHaveLength(1);
		});
	});

	it('never merges silently: an update only happens through a single match or an explicit choice', async () => {
		await env.importText(`${MAP}${OSI}${TCP}@end`);
		const before = await snapshot();
		const text = `${MAP}@topic basics Basics | from: Lecture I, Lecture II\n@fact\nbridge :: joins segments\n@end`;
		const result = await commitWith(await previewOf(text), new Map());
		expect(result.ok).toBe(false);
		expect(await snapshot()).toEqual(before);
	});
});
