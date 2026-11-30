import 'fake-indexeddb/auto';
import { randomUUID } from 'node:crypto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, type SnowpackDb } from '#lib/db/schema.ts';
import { CourseSchema, type Course } from '#lib/db/schemas/course.ts';
import { courseId, makeCourse } from '../engine/fixtures.ts';

/**
 * Dexie version 4 (UX pass): stored pastel course colours become book colours by hue; unknown or
 * missing values take the first book colour no live course uses; nothing else changes. Students
 * have courses on the live site, so every old value is covered.
 *
 * @see DATA_MODEL §3.1 and Decisions log "UX pass Q3"
 */

const V3_STORES = {
	courses: 'id, status, examDate, updatedAt',
	topics: 'id, courseId, [courseId+order], updatedAt',
	chunks: 'id, topicId, [topicId+order], updatedAt',
	notes: 'id, courseId, topicId, chunkId, type, updatedAt',
	cards: 'id, noteId, courseId, status, due, updatedAt',
	events: 'id, ts, cardId, sessionId, type, [cardId+ts]',
	media: 'id, hash, sourceHash',
	sessions: 'id, startedAt, mode',
	kv: 'key',
	logs: '++seq, ts, level, area'
};

let name = '';
let opened: SnowpackDb | undefined;

afterEach(async () => {
	opened?.close();
	await Dexie.delete(name);
});

/** A course as version 3 stored it: any colour value, or none. */
function oldCourse(n: number, color: string | undefined, extra: Partial<Course> = {}): unknown {
	const course = { ...makeCourse({ id: courseId(n), name: `c${n}`, createdAt: n, ...extra }) };
	const record = course as Record<string, unknown>;
	if (color === undefined) delete record.color;
	else record.color = color;
	return record;
}

async function migrate(courses: unknown[]): Promise<Course[]> {
	name = `migrate-v4-${randomUUID()}`;
	const v3 = new Dexie(name);
	v3.version(3).stores(V3_STORES);
	await v3.table('courses').bulkAdd(courses);
	v3.close();
	opened = createDb(name);
	const rows = (await opened.courses.toArray()) as Course[];
	return rows.sort((a, b) => a.createdAt - b.createdAt);
}

describe('Dexie v4 migration: book colours', () => {
	it('maps every pastel colour by hue', async () => {
		const pastels = ['lavender', 'peach', 'sage', 'sky', 'rose', 'butter'];
		const rows = await migrate(pastels.map((color, i) => oldCourse(i + 1, color)));
		expect(rows.map((c) => c.color)).toEqual([
			'plum',
			'blush',
			'pine',
			'slate',
			'oxblood',
			'brass'
		]);
		for (const row of rows) expect(CourseSchema.safeParse(row).success).toBe(true);
	});

	it('gives unknown and missing values the first colour no live course uses, by creation order', async () => {
		const rows = await migrate([
			oldCourse(1, 'rose'), // oxblood (mapped)
			oldCourse(2, 'sage', { deleted: true }), // pine (mapped), but a tombstone holds no colour
			oldCourse(3, 'magenta'), // unknown → pine, the first colour no live course uses
			oldCourse(4, 'night'), // already a book colour: kept
			oldCourse(5, undefined) // missing → plum (oxblood, pine, night are taken)
		]);
		expect(rows.map((c) => c.color)).toEqual(['oxblood', 'pine', 'pine', 'night', 'plum']);
	});

	it('cycles once all eight are used', async () => {
		const books = ['oxblood', 'pine', 'night', 'plum', 'teal', 'slate', 'brass', 'blush'];
		const rows = await migrate([...books.map((c, i) => oldCourse(i + 1, c)), oldCourse(9, 'x')]);
		expect(rows.map((c) => c.color)).toEqual([...books, 'oxblood']);
	});

	it('changes nothing but the colour, not even updatedAt', async () => {
		const before = oldCourse(1, 'peach', {
			updatedAt: 77,
			examDate: '2026-12-01',
			status: 'archived'
		}) as Record<string, unknown>;
		const [after] = await migrate([before]);
		expect(after).toStrictEqual({ ...before, color: 'blush' });
	});
});
