import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import { KV_SCHEMAS, type KvKey, type KvValue, type ShelfState } from '#lib/db/schemas/kv.ts';
import { FolderService } from '#lib/services/folder-service.ts';

/** A plain course: a fresh id, a name, an optional exam date (`YYYY-MM-DD`). */
function shelfCourse(name: string, examDate?: string): Course {
	return { id: randomUUID() as CourseId, name, examDate: examDate as Course['examDate'] } as Course;
}

/**
 * An in-memory `kv` for the Shelf. Writes are validated with `KV_SCHEMAS`, as `KvRepo` does;
 * `raw()` reads back exactly what was saved (undefined when nothing was).
 */
function memoryShelfKv(initial?: ShelfState) {
	const store = new Map<KvKey, unknown>();
	if (initial) store.set('shelf', KV_SCHEMAS.shelf.parse(initial));
	const kv: Pick<KvRepo, 'get' | 'set'> = {
		get: async <K extends KvKey>(key: K) => store.get(key) as KvValue<K> | undefined,
		set: async <K extends KvKey>(key: K, value: KvValue<K>) => {
			store.set(key, KV_SCHEMAS[key].parse(value));
		}
	};
	return { kv, raw: (): ShelfState | undefined => store.get('shelf') as ShelfState | undefined };
}

/** A service over a fake kv and a live-course list the test can change (a deleted course leaves it). */
function setup(live: Course[], initial?: ShelfState) {
	const shelf = memoryShelfKv(initial);
	const service = new FolderService({
		kv: shelf.kv,
		courses: { list: async () => live },
		newId: randomUUID
	});
	return { service, raw: shelf.raw };
}

const idOf = (course: Course) => course.id;

describe('FolderService: course membership', () => {
	it('a course can be in several folders', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		if (!maths.ok || !exam.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(exam.folder.id, idOf(a));
		const shelf = await service.read();
		expect(shelf.folders.map((f) => f.courseIds)).toEqual([[idOf(a)], [idOf(a)]]);
	});

	it('a course in no folder is listed as unfiled', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		expect((await service.read()).unfiled).toEqual([idOf(b)]);
	});

	it('addCourse appends to the end of the folder', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(b));
		await service.addCourse(maths.folder.id, idOf(a));
		expect((await service.read()).folders[0]?.courseIds).toEqual([idOf(b), idOf(a)]);
	});

	it('addCourse twice does not duplicate the course', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(maths.folder.id, idOf(a));
		expect((await service.read()).folders[0]?.courseIds).toEqual([idOf(a)]);
	});

	it('removeCourse removes only that link: the course stays listed, in other folders and in order', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		if (!maths.ok || !exam.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(exam.folder.id, idOf(a));

		await service.removeCourse(maths.folder.id, idOf(a));
		const shelf = await service.read();
		expect(shelf.folders.map((f) => f.courseIds)).toEqual([[], [idOf(a)]]);
		expect(shelf.order).toEqual([idOf(a)]);
		expect(shelf.unfiled).toEqual([]);
	});

	it('removeCourse of a course not in the folder does nothing', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await expect(service.removeCourse(maths.folder.id, idOf(a))).resolves.toBeUndefined();
		expect((await service.read()).unfiled).toEqual([idOf(a)]);
	});

	it('setFolders puts the course in exactly the given folders', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		const revision = await service.create('Revision');
		if (!maths.ok || !exam.ok || !revision.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(exam.folder.id, idOf(a));

		await service.setFolders(idOf(a), [revision.folder.id]);
		const shelf = await service.read();
		expect(shelf.folders.map((f) => f.courseIds)).toEqual([[], [], [idOf(a)]]);
	});

	it('setFolders appends the course at the end of newly ticked folders', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(b));

		await service.setFolders(idOf(a), [maths.folder.id]);
		expect((await service.read()).folders[0]?.courseIds).toEqual([idOf(b), idOf(a)]);
	});

	it('setFolders keeps the place of the course in folders that stay ticked', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const { service } = setup([a, b, c]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		if (!maths.ok || !exam.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(maths.folder.id, idOf(c));
		await service.addCourse(maths.folder.id, idOf(b));
		await service.addCourse(exam.folder.id, idOf(c));

		await service.setFolders(idOf(c), [maths.folder.id, exam.folder.id]);
		const shelf = await service.read();
		expect(shelf.folders[0]?.courseIds).toEqual([idOf(a), idOf(c), idOf(b)]);
		expect(shelf.folders[1]?.courseIds).toEqual([idOf(c)]);
	});

	it('setFolders with no folders takes the course out of all of them and keeps it in order', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		if (!maths.ok || !exam.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(exam.folder.id, idOf(a));

		await service.setFolders(idOf(a), []);
		const shelf = await service.read();
		expect(shelf.folders.map((f) => f.courseIds)).toEqual([[], []]);
		expect(shelf.unfiled).toEqual([idOf(a)]);
		expect(shelf.order).toEqual([idOf(a)]);
	});
});

describe('FolderService: reading the Shelf', () => {
	it('an empty Shelf has no folders, and every course is unfiled and in order, A–Z', async () => {
		const bio = shelfCourse('Biology');
		const alg = shelfCourse('Algebra');
		const chem = shelfCourse('Chemistry');
		const { service } = setup([bio, alg, chem]);
		const shelf = await service.read();
		expect(shelf.folders).toEqual([]);
		expect(shelf.unfiled).toEqual([idOf(alg), idOf(bio), idOf(chem)]);
		expect(shelf.order).toEqual([idOf(alg), idOf(bio), idOf(chem)]);
	});

	it('unfiled holds only live courses that are in no folder, A–Z', async () => {
		const bio = shelfCourse('Biology');
		const alg = shelfCourse('Algebra');
		const chem = shelfCourse('Chemistry');
		const { service } = setup([bio, alg, chem]);
		const maths = await service.create('Maths');
		if (!maths.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(chem));
		expect((await service.read()).unfiled).toEqual([idOf(alg), idOf(bio)]);
	});

	it('a deleted course is dropped on read from folders, unfiled and order', async () => {
		const alg = shelfCourse('Algebra');
		const gone = shelfCourse('Gone');
		const shelf = await readStoredWithDeleted(alg, gone);
		expect(shelf.folders[0]?.courseIds).toEqual([idOf(alg)]);
		expect(shelf.unfiled).toEqual([]);
		expect(shelf.order).toEqual([idOf(alg)]);
	});

	it('the dropped course is also gone from what is saved next', async () => {
		const alg = shelfCourse('Algebra');
		const bio = shelfCourse('Biology');
		const gone = shelfCourse('Gone');
		const stored: ShelfState = {
			folders: [
				{ id: randomUUID() as FolderId, name: 'Maths', courseIds: [idOf(gone), idOf(alg)] }
			],
			order: [idOf(gone), idOf(alg)]
		};
		const { service, raw } = setup([alg, bio], stored);
		const folderId = stored.folders[0]?.id as FolderId;
		await service.addCourse(folderId, idOf(bio));
		expect(raw()?.folders[0]?.courseIds).toEqual([idOf(alg), idOf(bio)]);
		expect(raw()?.order).toEqual([idOf(alg), idOf(bio)]);
	});

	it('folders come back in the order they were created', async () => {
		const { service } = setup([]);
		await service.create('Zeta');
		await service.create('Alpha');
		expect((await service.read()).folders.map((f) => f.name)).toEqual(['Zeta', 'Alpha']);
	});
});

/**
 * Reads a Shelf whose stored state still names `gone`, a course no longer in the live list
 * (deleted): it sits in a folder and in "My order" before `alive`.
 */
function readStoredWithDeleted(alive: Course, gone: Course) {
	const stored: ShelfState = {
		folders: [
			{ id: randomUUID() as FolderId, name: 'Maths', courseIds: [idOf(gone), idOf(alive)] }
		],
		order: [idOf(gone), idOf(alive)]
	};
	const { service } = setup([alive], stored);
	return service.read();
}
