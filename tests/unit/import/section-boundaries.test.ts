import 'fake-indexeddb/auto';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CourseId, TopicId } from '#lib/db/schemas/common.ts';
import { ContentStore } from '#lib/db/repos/content-store.ts';
import { DeviceRepo } from '#lib/db/repos/device-repo.ts';
import { createDb, type SnowpackDb } from '#lib/db/schema.ts';
import { buildPlan, type ImportPlan, type PlannedTopic } from '#lib/import/build.ts';
import { parseImport } from '#lib/import/parser.ts';
import { Logger } from '#lib/log/logger.ts';
import { ImportService } from '#lib/services/import-service.ts';

/**
 * Notes belong to the topic and section they are written under.
 * @see docs/UX_FIX_PASS.md Part E; docs/PROMPTS.md §3, §7; Decisions log "Import v2: topics by key"
 */

function plan(text: string): ImportPlan {
	// Without @end the last section counts as a cut-off reply and is dropped (PROMPTS §7).
	const { document } = parseImport(
		text.includes('@end')
			? text
			: `${text}
@end`
	);
	return buildPlan(document, { files: new Set(), newId: randomUUID }).plan;
}

function topicNamed(p: ImportPlan, name: string): PlannedTopic {
	const topic = p.topics.find((t) => t.name === name);
	if (!topic) throw new Error(`No topic ${name}`);
	return topic;
}

const json = (value: unknown) => JSON.stringify(value);

/** Notes of a topic written under section `index`. */
function inSection(topic: PlannedTopic, index: number) {
	return topic.notes.filter((n) => n.chunkIndex === index);
}

const TWO_TOPICS = [
	'@topic net Networking | from: Lecture 1, Lecture 2',
	'@summary',
	'Layers move data between hosts.',
	'@section OSI',
	'@read',
	'The OSI model has seven layers.',
	'@fact',
	'TCP :: reliable, connection-oriented transport',
	'@fact',
	'UDP :: unreliable, connectionless transport',
	'@topic db Databases | from: Lecture 2',
	'@summary',
	'Relational design avoids anomalies.',
	'@section Normalisation',
	'@read',
	'Normal forms remove redundancy.',
	'@cloze',
	'A table in 2NF has no {{partial dependency}} on the key.',
	'@fact',
	'2NF :: no partial dependencies on a composite key',
	'@end'
].join('\n');

describe('import structure: notes stay in the topic and section they are written under', () => {
	it('puts no note in the previous topic after @topic B (with @summary)', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: first',
				'@topic b Beta',
				'@summary',
				'Beta is about b.',
				'@fact',
				'b1 :: second'
			].join('\n')
		);
		const a = topicNamed(p, 'Alpha');
		const b = topicNamed(p, 'Beta');
		expect(a.notes).toHaveLength(1);
		expect(json(a.notes)).not.toContain('b1');
		expect(b.notes).toHaveLength(1);
		expect(json(b.notes)).toContain('b1');
	});

	it('puts no note in the previous topic after @topic B (without @summary)', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: first',
				'@topic b Beta',
				'@fact',
				'b1 :: second'
			].join('\n')
		);
		expect(json(topicNamed(p, 'Alpha').notes)).not.toContain('b1');
		expect(json(topicNamed(p, 'Beta').notes)).toContain('b1');
		// Alpha's last section holds only Alpha's note.
		expect(inSection(topicNamed(p, 'Alpha'), 0)).toHaveLength(1);
	});

	it('puts no note in the previous topic when plain lines follow @topic B', () => {
		// SPEC-GAP: plain lines under @topic (no @summary) may be ignored or an error; only note placement is checked.
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: first',
				'@topic b Beta',
				'some plain line',
				'another plain line',
				'@fact',
				'b1 :: second'
			].join('\n')
		);
		expect(json(topicNamed(p, 'Alpha').notes)).not.toContain('b1');
		expect(json(topicNamed(p, 'Alpha').chunks)).not.toContain('plain line');
		expect(json(topicNamed(p, 'Beta').notes)).toContain('b1');
	});

	it('keeps notes under @section X inside that section only', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: 1',
				'@section Two',
				'@read',
				'Text two.',
				'@fact',
				'a2 :: 2'
			].join('\n')
		);
		const a = topicNamed(p, 'Alpha');
		expect(a.chunks.map((c) => c.title)).toEqual(['One', 'Two']);
		expect(json(inSection(a, 0))).toContain('a1');
		expect(json(inSection(a, 0))).not.toContain('a2');
		expect(json(inSection(a, 1))).toContain('a2');
		expect(json(inSection(a, 1))).not.toContain('a1');
	});

	it('@tag does not move notes to another section', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: 1',
				'@tag extra',
				'@fact',
				'a2 :: 2',
				'@section Two',
				'@read',
				'Text two.',
				'@fact',
				'a3 :: 3'
			].join('\n')
		);
		const a = topicNamed(p, 'Alpha');
		expect(a.chunks.map((c) => c.title)).toEqual(['One', 'Two']);
		expect(inSection(a, 0)).toHaveLength(2);
		expect(json(inSection(a, 0))).toContain('a2');
		expect(inSection(a, 1)).toHaveLength(1);
		expect(json(inSection(a, 1))).toContain('a3');
	});

	it('@tag in a new topic does not attach its notes to the previous topic section', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: 1',
				'@topic b Beta',
				'@tag t',
				'@fact',
				'b1 :: 2'
			].join('\n')
		);
		expect(json(topicNamed(p, 'Alpha').notes)).not.toContain('b1');
		expect(inSection(topicNamed(p, 'Alpha'), 0)).toHaveLength(1);
		expect(json(topicNamed(p, 'Beta').notes)).toContain('b1');
	});

	it('notes before the first @section belong to their topic and to no section', () => {
		const p = plan(
			[
				'@topic a Alpha',
				'@section One',
				'@read',
				'Text one.',
				'@fact',
				'a1 :: 1',
				'@topic b Beta',
				'@fact',
				'b0 :: before any section',
				'@section Only',
				'@read',
				'Text only.',
				'@fact',
				'b1 :: in section'
			].join('\n')
		);
		const a = topicNamed(p, 'Alpha');
		const b = topicNamed(p, 'Beta');
		const loose = b.notes.filter((n) => n.chunkIndex === undefined);
		expect(loose).toHaveLength(1);
		expect(json(loose)).toContain('b0');
		expect(json(a.notes)).not.toContain('b0');
		expect(inSection(a, 0)).toHaveLength(1);
		expect(json(inSection(b, 0))).toContain('b1');
		expect(json(inSection(b, 0))).not.toContain('b0');
	});

	it('a two-topic paste gives each section only its own notes', () => {
		const p = plan(TWO_TOPICS);
		const net = topicNamed(p, 'Networking');
		const db = topicNamed(p, 'Databases');
		expect(net.chunks.map((c) => c.title)).toEqual(['OSI']);
		expect(db.chunks.map((c) => c.title)).toEqual(['Normalisation']);

		const netText = json(net.notes);
		expect(netText).toContain('TCP');
		expect(netText).toContain('UDP');
		expect(netText).not.toContain('2NF');
		expect(netText).not.toContain('partial dependenc');

		const dbText = json(db.notes);
		expect(dbText).toContain('2NF');
		expect(dbText).not.toContain('TCP');
		expect(dbText).not.toContain('UDP');

		expect(json(net.chunks)).not.toContain('2NF');
		expect(json(db.chunks)).not.toContain('TCP');
		for (const note of net.notes) expect(note.chunkIndex).toBe(0);
		for (const note of db.notes) expect(note.chunkIndex).toBe(0);
	});
});

describe('ImportService: a topic key reopens the topic with that key', () => {
	let db: SnowpackDb;
	let store: ContentStore;
	let service: ImportService;
	let courseId: CourseId;
	let dbCount = 0;

	beforeEach(async () => {
		dbCount += 1;
		db = createDb(`section-boundaries-${dbCount}`);
		const device = new DeviceRepo(db, randomUUID);
		store = new ContentStore(db, {
			clock: () => 5_000,
			newId: randomUUID,
			getDeviceId: () => device.getDeviceId()
		});
		const logger = new Logger({ sink: { append: async () => {} }, clock: () => 5_000 });
		service = new ImportService(
			store,
			{
				encode: async (source) => ({
					ok: true,
					value: { blob: source, width: 1, height: 1, mime: 'image/webp' }
				})
			},
			randomUUID,
			logger
		);
		courseId = (await service.createCourse('Mixed')).id;
	});

	afterEach(async () => {
		await db.delete();
	});

	async function commit(text: string): Promise<void> {
		const preview = await service.preview(courseId, text, []);
		const result = await service.commit(courseId, preview, new Map());
		if (!result.ok) throw new Error(result.error);
	}

	async function contents(topicName: string) {
		const topics = await store.topics.listByCourse(courseId);
		const matches = topics.filter((t) => t.name === topicName);
		const topic = matches[0];
		if (!topic) throw new Error(`No topic ${topicName}`);
		const chunks = await store.chunks.listByTopic(topic.id as TopicId);
		const notes = await store.notes.listByTopic(topic.id as TopicId);
		return { matches, chunks, notes };
	}

	it('stores each topic with only its own sections and notes on the first import', async () => {
		await commit(TWO_TOPICS);
		const net = await contents('Networking');
		const dbs = await contents('Databases');
		expect(net.chunks.map((c) => c.title)).toEqual(['OSI']);
		expect(dbs.chunks.map((c) => c.title)).toEqual(['Normalisation']);
		expect(JSON.stringify(net.notes)).not.toContain('2NF');
		expect(JSON.stringify(dbs.notes)).not.toContain('TCP');
		for (const note of net.notes) expect(note.chunkId).toBe(net.chunks[0]?.id);
		for (const note of dbs.notes) expect(note.chunkId).toBe(dbs.chunks[0]?.id);
	});

	it('importing the same two-topic paste twice keeps each topic with only its own sections and notes', async () => {
		await commit(TWO_TOPICS);
		await commit(TWO_TOPICS);

		const topics = await store.topics.listByCourse(courseId);
		expect(topics.map((t) => t.name).sort()).toEqual(['Databases', 'Networking']);

		const net = await contents('Networking');
		const dbs = await contents('Databases');
		expect(net.matches).toHaveLength(1);
		expect(dbs.matches).toHaveLength(1);

		expect(net.chunks.every((c) => !JSON.stringify(c).includes('2NF'))).toBe(true);
		expect(dbs.chunks.every((c) => !JSON.stringify(c).includes('TCP'))).toBe(true);
		expect(net.chunks.map((c) => c.title)).not.toContain('Normalisation');
		expect(dbs.chunks.map((c) => c.title)).not.toContain('OSI');

		expect(JSON.stringify(net.notes)).not.toContain('2NF');
		expect(JSON.stringify(net.notes)).not.toContain('partial dependenc');
		expect(JSON.stringify(dbs.notes)).not.toContain('TCP');
		expect(JSON.stringify(dbs.notes)).not.toContain('UDP');
		for (const note of net.notes) {
			expect(net.chunks.map((c) => c.id)).toContain(note.chunkId);
		}
		for (const note of dbs.notes) {
			expect(dbs.chunks.map((c) => c.id)).toContain(note.chunkId);
		}
	});
});
