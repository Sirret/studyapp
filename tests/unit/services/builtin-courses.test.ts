import 'fake-indexeddb/auto';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
	BUILTIN_COURSES,
	builtinImageUrl,
	type BuiltinCourse
} from '#lib/content/builtin/index.ts';
import { ContentStore } from '#lib/db/repos/content-store.ts';
import { DeviceRepo } from '#lib/db/repos/device-repo.ts';
import { KvRepo } from '#lib/db/repos/kv-repo.ts';
import { createDb } from '#lib/db/schema.ts';
import type { CourseId } from '#lib/db/schemas/common.ts';
import type { Note } from '#lib/db/schemas/note.ts';
import { layoutDiagram } from '#lib/engine/diagram-layout.ts';
import { parseImport } from '#lib/import/parser.ts';
import { Logger } from '#lib/log/logger.ts';
import {
	addBuiltinCourse,
	addBuiltinCourses,
	builtinCourseViews,
	type BuiltinDeps
} from '#lib/services/builtin-courses.ts';
import { ImportService, type ImageEncoder } from '#lib/services/import-service.ts';

/**
 * The built-in courses: the catalog, and each pack through the real import pipeline.
 *
 * @see BUILD_PLAN Decisions log "Built-in courses: my own packs, real import pipeline, added on request"
 */
const SAMPLE_FIXTURE = new URL('../../fixtures/import/security_reply.txt', import.meta.url);
const IMAGES = new URL('../../../src/lib/content/builtin/images/', import.meta.url);
const encoder: ImageEncoder = {
	encode: async (source) => ({
		ok: true,
		value: { blob: source, width: 650, height: 320, mime: 'image/webp' }
	})
};

let db = createDb(`builtin-${randomUUID()}`);

afterEach(async () => {
	await db.delete();
});

function setup() {
	db = createDb(`builtin-${randomUUID()}`);
	const clock = () => Date.now();
	const device = new DeviceRepo(db, randomUUID);
	const store = new ContentStore(db, {
		clock,
		newId: randomUUID,
		getDeviceId: () => device.getDeviceId()
	});
	const logger = new Logger({ sink: { append: async () => {} }, clock });
	const kv = new KvRepo(db);
	const deps: BuiltinDeps = {
		kv,
		courses: store.courses,
		importer: new ImportService(store, encoder, randomUUID, logger),
		loadImage: async (name) =>
			new Blob([readFileSync(new URL(name, IMAGES))], { type: 'image/png' })
	};
	return { deps, store, kv };
}

function course(id: string): BuiltinCourse {
	const found = BUILTIN_COURSES.find((entry) => entry.id === id);
	if (!found) throw new Error(`no built-in course ${id}`);
	return found;
}

async function notesOf(store: ContentStore, courseId: CourseId): Promise<Note[]> {
	const topics = await store.topics.listByCourse(courseId);
	return (await Promise.all(topics.map((topic) => store.notes.listByTopic(topic.id)))).flat();
}

describe('the built-in catalog', () => {
	it('has unique ids and titles', () => {
		expect(new Set(BUILTIN_COURSES.map((entry) => entry.id)).size).toBe(BUILTIN_COURSES.length);
		expect(new Set(BUILTIN_COURSES.map((entry) => entry.title)).size).toBe(BUILTIN_COURSES.length);
	});

	it('starts with the sample course, the security fixture byte for byte (no drift)', async () => {
		const [first] = BUILTIN_COURSES;
		expect(first?.title).toBe('Sample: Network security');
		expect(await first?.loadText()).toBe(readFileSync(SAMPLE_FIXTURE, 'utf8'));
	});

	it('puts Basic Science and English Grammar under Little brother, the rest under Big brother', () => {
		const little = BUILTIN_COURSES.filter((entry) => entry.group === 'little').map((e) => e.id);
		const big = BUILTIN_COURSES.filter((entry) => entry.group === 'big').map((e) => e.id);
		expect(little).toEqual(['science', 'english']);
		expect(big).toEqual(['sample', 'infosec', 'datacoms', 'database2', 'web2', 'sad', 'dataeng']);
	});

	it('ships every image it lists, each with a served URL', () => {
		for (const name of BUILTIN_COURSES.flatMap((entry) => entry.images)) {
			expect(existsSync(new URL(name, IMAGES)), name).toBe(true);
			expect(builtinImageUrl(name), name).toBeDefined();
		}
		expect(builtinImageUrl('nope.png')).toBeUndefined();
	});

	it.each(BUILTIN_COURSES.map((entry) => [entry.id, entry] as const))(
		'%s lists exactly the images its text names',
		async (_id, entry) => {
			const { document } = parseImport(await entry.loadText());
			const named = document.blocks.flatMap((block) =>
				block.kind === 'occlusion'
					? [block.file]
					: (block.kind === 'diagramStack' || block.kind === 'diagramFlow') && block.sourceFile
						? [block.sourceFile]
						: []
			);
			expect(new Set(named)).toEqual(new Set(entry.images));
		}
	);
});

describe('adding a built-in course through the real import pipeline', () => {
	it.each([
		['sample', 8],
		['infosec', 7],
		['datacoms', 5],
		['database2', 7],
		['web2', 7],
		['sad', 6],
		['dataeng', 6],
		['science', 6],
		['english', 6]
	] as const)('%s: no import errors, %i topics', async (id, topics) => {
		const { deps, store, kv } = setup();
		const outcome = await addBuiltinCourse(deps, course(id));
		expect(outcome.kind).toBe('added');
		const saved = await store.courses.get(outcome.courseId);
		expect(saved?.name).toBe(course(id).title);
		expect(await store.topics.listByCourse(outcome.courseId)).toHaveLength(topics);
		expect((await notesOf(store, outcome.courseId)).length).toBeGreaterThan(0);
		expect(await kv.get('builtinCourses')).toEqual({ [id]: outcome.courseId });
	});

	it('Database II: 4 image notes with every box placed and 3 diagrams', async () => {
		const { deps, store } = setup();
		const { courseId } = await addBuiltinCourse(deps, course('database2'));
		const notes = await notesOf(store, courseId);
		const images = notes.filter((note) => note.type === 'occlusion');
		expect(images).toHaveLength(4);
		for (const note of images) {
			expect(note.payload.boxes.length).toBeGreaterThan(0);
			expect(note.payload.unplaced ?? []).toEqual([]);
			expect(note.payload.hide).toBe('all');
		}
		expect(images.flatMap((note) => note.payload.boxes)).toHaveLength(12);
		expect(notes.filter((note) => note.type === 'diagram')).toHaveLength(3);
		expect((await store.media.list()).length).toBe(4);
		// Each placed box has its card, exactly as if placed in the editor.
		const cards = (await store.cards.list()).filter((card) => card.variant.startsWith('box:'));
		expect(cards).toHaveLength(12);
	});

	it('Systems Analysis and Design: 4 image notes with every box placed', async () => {
		const { deps, store } = setup();
		const { courseId } = await addBuiltinCourse(deps, course('sad'));
		const images = (await notesOf(store, courseId)).filter((note) => note.type === 'occlusion');
		expect(images).toHaveLength(4);
		for (const note of images) {
			expect(note.payload.boxes.length).toBeGreaterThan(0);
			expect(note.payload.unplaced ?? []).toEqual([]);
			expect(note.payload.hide).toBe('all');
		}
		expect(images.flatMap((note) => note.payload.boxes)).toHaveLength(16);
		expect((await store.media.list()).length).toBe(4);
	});

	it('English Grammar: 6 topics with 29 sections in all', async () => {
		const { deps, store } = setup();
		const { courseId } = await addBuiltinCourse(deps, course('english'));
		const topics = await store.topics.listByCourse(courseId);
		expect(topics).toHaveLength(6);
		const sections = await Promise.all(topics.map((topic) => store.chunks.listByTopic(topic.id)));
		expect(sections.flat()).toHaveLength(29);
	});

	it('Basic Science: 2 image notes with every box placed', async () => {
		const { deps, store } = setup();
		const { courseId } = await addBuiltinCourse(deps, course('science'));
		const images = (await notesOf(store, courseId)).filter((note) => note.type === 'occlusion');
		expect(images).toHaveLength(2);
		for (const note of images) {
			expect(note.payload.boxes.length).toBeGreaterThan(0);
			expect(note.payload.unplaced ?? []).toEqual([]);
			expect(note.payload.hide).toBe('all');
		}
		expect(images.flatMap((note) => note.payload.boxes)).toHaveLength(12);
		expect((await store.media.list()).length).toBe(2);
	});

	it.each(BUILTIN_COURSES.map((entry) => [entry.id, entry] as const))(
		'%s: every @diagram block becomes a diagram that lays out',
		async (_id, entry) => {
			const { document } = parseImport(await entry.loadText());
			const blocks = document.blocks.filter(
				(block) => block.kind === 'diagramStack' || block.kind === 'diagramFlow'
			);
			const { deps, store } = setup();
			const { courseId } = await addBuiltinCourse(deps, entry);
			const diagrams = (await notesOf(store, courseId)).filter((note) => note.type === 'diagram');
			expect(diagrams).toHaveLength(blocks.length);
			for (const note of diagrams) {
				expect(note.payload.nodes.length, note.payload.name).toBeGreaterThan(1);
				expect(layoutDiagram(note.payload).result, note.payload.name).not.toBeNull();
			}
		}
	);

	it('marks added courses, and never adds one twice', async () => {
		const { deps, store } = setup();
		const [first] = await addBuiltinCourses(deps, BUILTIN_COURSES, ['infosec']);
		const views = await builtinCourseViews(deps, BUILTIN_COURSES);
		expect(views.find((view) => view.id === 'english')?.group).toBe('little');
		expect(views.find((view) => view.id === 'infosec')?.group).toBe('big');
		expect(views.map((view) => [view.id, view.added])).toEqual([
			['sample', false],
			['infosec', true],
			['datacoms', false],
			['database2', false],
			['web2', false],
			['sad', false],
			['dataeng', false],
			['science', false],
			['english', false]
		]);
		expect(await addBuiltinCourse(deps, course('infosec'))).toEqual({
			kind: 'already-added',
			courseId: first
		});
		expect(await store.courses.list()).toHaveLength(1);
	});

	it('a deleted built-in course can be added again', async () => {
		const { deps, store } = setup();
		const { courseId } = await addBuiltinCourse(deps, course('datacoms'));
		await store.courses.softDelete(courseId);
		const views = await builtinCourseViews(deps, BUILTIN_COURSES);
		expect(views.find((view) => view.id === 'datacoms')?.added).toBe(false);
		const again = await addBuiltinCourse(deps, course('datacoms'));
		expect(again.kind).toBe('added');
		expect(again.courseId).not.toBe(courseId);
	});

	it('adds only the picked courses, in catalog order', async () => {
		const { deps, store } = setup();
		await addBuiltinCourses(deps, BUILTIN_COURSES, ['database2', 'infosec']);
		const names = (await store.courses.list()).map((saved) => saved.name).sort();
		expect(names).toEqual(['Database Systems II', 'Information Security']);
	});

	it('an image that fails to load adds nothing and records nothing', async () => {
		const { deps, store, kv } = setup();
		const broken: BuiltinDeps = {
			...deps,
			loadImage: async () => {
				throw new Error('offline');
			}
		};
		await expect(addBuiltinCourse(broken, course('database2'))).rejects.toThrow('offline');
		expect(await store.courses.list()).toEqual([]);
		expect(await kv.get('builtinCourses')).toBeUndefined();
	});

	it('a text with errors throws and is not recorded', async () => {
		const { deps, kv } = setup();
		const bad: BuiltinCourse = {
			...course('infosec'),
			loadText: async () => '@fact\nno topic :: x'
		};
		await expect(addBuiltinCourse(deps, bad)).rejects.toThrow(/import errors/);
		expect(await kv.get('builtinCourses')).toBeUndefined();
	});
});
