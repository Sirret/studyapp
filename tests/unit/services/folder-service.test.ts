import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FOLDER_NAME_MAX } from '#lib/config/defaults.ts';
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

describe('FolderService: folder names', () => {
	it('trims the name when a folder is created', async () => {
		const { service } = setup([]);
		const result = await service.create('  Maths  ');
		expect(result).toMatchObject({ ok: true, folder: { name: 'Maths', courseIds: [] } });
	});

	it('refuses an empty name with problem "empty"', async () => {
		const { service, raw } = setup([]);
		expect(await service.create('')).toEqual({ ok: false, problem: 'empty' });
		expect(raw()).toBeUndefined();
	});

	it('refuses a name that is only spaces with problem "empty"', async () => {
		const { service } = setup([]);
		expect(await service.create('   ')).toEqual({ ok: false, problem: 'empty' });
	});

	it('refuses 41 characters after trimming with problem "too-long"', async () => {
		const { service, raw } = setup([]);
		const name = `  ${'a'.repeat(FOLDER_NAME_MAX + 1)}  `;
		expect(await service.create(name)).toEqual({ ok: false, problem: 'too-long' });
		expect(raw()).toBeUndefined();
	});

	it('accepts exactly FOLDER_NAME_MAX characters', async () => {
		const { service } = setup([]);
		const result = await service.create('a'.repeat(FOLDER_NAME_MAX));
		expect(result.ok).toBe(true);
	});

	it('counts the length after trimming, so padding does not make a name too long', async () => {
		const { service } = setup([]);
		const result = await service.create(` ${'b'.repeat(FOLDER_NAME_MAX)} `);
		expect(result).toMatchObject({ ok: true, folder: { name: 'b'.repeat(FOLDER_NAME_MAX) } });
	});

	it('refuses a name already used, ignoring case and surrounding spaces, with problem "taken"', async () => {
		const { service } = setup([]);
		await service.create('Maths');
		expect(await service.create('maths')).toEqual({ ok: false, problem: 'taken' });
		expect(await service.create('  MATHS ')).toEqual({ ok: false, problem: 'taken' });
	});

	it('a refused create saves nothing', async () => {
		const { service, raw } = setup([]);
		await service.create('Maths');
		await service.create('MATHS');
		await service.create('');
		expect(raw()?.folders.map((f) => f.name)).toEqual(['Maths']);
	});

	it('uses the injected newId for the new folder', async () => {
		const fixed = randomUUID() as FolderId;
		const shelf = memoryShelfKv();
		const service = new FolderService({
			kv: shelf.kv,
			courses: { list: async () => [] },
			newId: () => fixed
		});
		const result = await service.create('Physics');
		expect(result).toMatchObject({ ok: true, folder: { id: fixed } });
	});

	it('a new folder goes to the end', async () => {
		const { service, raw } = setup([]);
		await service.create('Maths');
		await service.create('Physics');
		expect(raw()?.folders.map((f) => f.name)).toEqual(['Maths', 'Physics']);
	});

	it('renames a folder, trimming the new name', async () => {
		const { service, raw } = setup([]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		const result = await service.rename(created.folder.id, '  Physics  ');
		expect(result).toMatchObject({ ok: true, folder: { name: 'Physics' } });
		expect(raw()?.folders[0]?.name).toBe('Physics');
	});

	it('refuses an empty rename with "empty" and keeps the old name', async () => {
		const { service, raw } = setup([]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		expect(await service.rename(created.folder.id, '  ')).toEqual({ ok: false, problem: 'empty' });
		expect(raw()?.folders[0]?.name).toBe('Maths');
	});

	it('refuses a rename to 41 characters with "too-long"', async () => {
		const { service } = setup([]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		const result = await service.rename(created.folder.id, 'x'.repeat(FOLDER_NAME_MAX + 1));
		expect(result).toEqual({ ok: false, problem: 'too-long' });
	});

	it('refuses a rename to another folder\'s name in other case with "taken"', async () => {
		const { service } = setup([]);
		await service.create('Maths');
		const physics = await service.create('Physics');
		if (!physics.ok) throw new Error('setup: create should succeed');
		expect(await service.rename(physics.folder.id, 'MATHS')).toEqual({
			ok: false,
			problem: 'taken'
		});
	});

	it('allows renaming a folder to its own name in other case', async () => {
		const { service, raw } = setup([]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		const result = await service.rename(created.folder.id, 'MATHS');
		expect(result).toMatchObject({ ok: true, folder: { name: 'MATHS' } });
		expect(raw()?.folders[0]?.name).toBe('MATHS');
	});

	it('allows renaming a folder to its exact current name', async () => {
		const { service } = setup([]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		const result = await service.rename(created.folder.id, 'Maths');
		expect(result.ok).toBe(true);
	});

	it('a refused rename changes nothing else in the folder', async () => {
		const course = shelfCourse('Algebra');
		const { service, raw } = setup([course]);
		const created = await service.create('Maths');
		if (!created.ok) throw new Error('setup: create should succeed');
		await service.addCourse(created.folder.id, idOf(course));
		await service.rename(created.folder.id, '');
		expect(raw()?.folders[0]).toMatchObject({ name: 'Maths', courseIds: [idOf(course)] });
	});

	it('renaming an unknown folder id throws', async () => {
		const { service } = setup([]);
		await expect(service.rename(randomUUID() as FolderId, 'Physics')).rejects.toThrow();
	});
});

describe('FolderService: removing folders', () => {
	it('deleting a folder keeps its courses on the Shelf (in order and unfiled)', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b]);
		const folder = await service.create('Maths');
		if (!folder.ok) throw new Error('setup: create should succeed');
		await service.addCourse(folder.folder.id, idOf(a));
		await service.addCourse(folder.folder.id, idOf(b));

		await service.remove(folder.folder.id);
		const shelf = await service.read();
		expect(shelf.folders).toEqual([]);
		expect(shelf.order).toEqual([idOf(a), idOf(b)]);
		expect(shelf.unfiled).toEqual([idOf(a), idOf(b)]);
	});

	it('deleting a folder leaves a course that is still in another folder where it is', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		const maths = await service.create('Maths');
		const exam = await service.create('Exams');
		if (!maths.ok || !exam.ok) throw new Error('setup: create should succeed');
		await service.addCourse(maths.folder.id, idOf(a));
		await service.addCourse(exam.folder.id, idOf(a));

		await service.remove(maths.folder.id);
		const shelf = await service.read();
		expect(shelf.folders.map((f) => f.courseIds)).toEqual([[idOf(a)]]);
		expect(shelf.unfiled).toEqual([]);
	});

	it('deleting an unknown folder id does nothing', async () => {
		const a = shelfCourse('Algebra');
		const { service } = setup([a]);
		await service.create('Maths');
		await expect(service.remove(randomUUID() as FolderId)).resolves.toBeUndefined();
		expect((await service.read()).folders.map((f) => f.name)).toEqual(['Maths']);
	});
});
