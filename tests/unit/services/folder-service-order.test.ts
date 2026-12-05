import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { CourseId } from '#lib/db/schemas/common.ts';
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

/** A service over a fake kv and a live-course list the test can change. */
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

describe('FolderService: "My order" moves', () => {
	it('move up swaps the course with the one before it, and saves the order', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const { service, raw } = setup([a, b, c], { folders: [], order: [idOf(a), idOf(b), idOf(c)] });
		expect(await service.move(idOf(b), 'up')).toEqual([idOf(b), idOf(a), idOf(c)]);
		expect(raw()?.order).toEqual([idOf(b), idOf(a), idOf(c)]);
	});

	it('move down swaps the course with the one after it', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const { service } = setup([a, b, c], { folders: [], order: [idOf(a), idOf(b), idOf(c)] });
		expect(await service.move(idOf(b), 'down')).toEqual([idOf(a), idOf(c), idOf(b)]);
	});

	it('move to top puts the course first and keeps the others in order', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const d = shelfCourse('Driving');
		const { service } = setup([a, b, c, d], {
			folders: [],
			order: [idOf(a), idOf(b), idOf(c), idOf(d)]
		});
		expect(await service.move(idOf(c), 'top')).toEqual([idOf(c), idOf(a), idOf(b), idOf(d)]);
	});

	it('move up on the first course, down on the last, and top on the first change nothing', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const order = [idOf(a), idOf(b), idOf(c)];
		const { service, raw } = setup([a, b, c], { folders: [], order: [...order] });
		expect(await service.move(idOf(a), 'up')).toEqual(order);
		expect(await service.move(idOf(a), 'top')).toEqual(order);
		expect(await service.move(idOf(c), 'down')).toEqual(order);
		expect(raw()?.order).toEqual(order);
	});

	it('moving a course that is not in the order changes nothing', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b], { folders: [], order: [idOf(a), idOf(b)] });
		expect(await service.move(randomUUID() as CourseId, 'up')).toEqual([idOf(a), idOf(b)]);
	});

	// SPEC-GAP: with no stored order, the spec does not say where `move` starts. Reading chosen: it
	// starts from the effective "My order" (A–Z for courses not yet ordered), which is the list the
	// card menu shows.
	it('moves within the effective order when nothing is stored yet (courses A–Z)', async () => {
		const bio = shelfCourse('Biology');
		const alg = shelfCourse('Algebra');
		const chem = shelfCourse('Chemistry');
		const { service } = setup([bio, alg, chem]);
		expect(await service.move(idOf(chem), 'top')).toEqual([idOf(chem), idOf(alg), idOf(bio)]);
	});
});

describe('FolderService: saving a whole "My order"', () => {
	it('setOrder saves the order and returns it', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const { service, raw } = setup([a, b, c]);
		const saved = await service.setOrder([idOf(c), idOf(a), idOf(b)]);
		expect(saved).toEqual([idOf(c), idOf(a), idOf(b)]);
		expect(raw()?.order).toEqual([idOf(c), idOf(a), idOf(b)]);
		expect((await service.read()).order).toEqual([idOf(c), idOf(a), idOf(b)]);
	});

	it('setOrder drops ids that are no longer live', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const gone = shelfCourse('Gone');
		const { service, raw } = setup([a, b]);
		const saved = await service.setOrder([idOf(b), idOf(gone), idOf(a)]);
		expect(saved).toEqual([idOf(b), idOf(a)]);
		expect(raw()?.order).not.toContain(idOf(gone));
	});

	// SPEC-GAP: the spec says setOrder "appends missing live ones" without naming the order. Reading
	// chosen: appended A–Z, like courses not in a stored order elsewhere.
	it('setOrder appends live courses missing from the given order, A–Z', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const { service } = setup([a, b, c]);
		expect(await service.setOrder([idOf(c)])).toEqual([idOf(c), idOf(a), idOf(b)]);
	});
});

describe('FolderService: reading "My order"', () => {
	it('lists the stored order first, skipping unknown ids, then new courses A–Z', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const c = shelfCourse('Chemistry');
		const d = shelfCourse('Driving');
		const ghost = randomUUID() as CourseId;
		const { service } = setup([a, b, c, d], {
			folders: [],
			order: [idOf(c), ghost, idOf(a)]
		});
		expect((await service.read()).order).toEqual([idOf(c), idOf(a), idOf(b), idOf(d)]);
	});

	it('a deleted course is skipped in the order even though it is stored', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const gone = shelfCourse('Gone');
		const { service } = setup([a, b], {
			folders: [],
			order: [idOf(gone), idOf(b), idOf(a)]
		});
		expect((await service.read()).order).toEqual([idOf(b), idOf(a)]);
	});

	it('a course added after the order was saved goes to the end, A–Z', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const newer = shelfCourse('Art');
		const { service } = setup([a, b, newer], { folders: [], order: [idOf(b), idOf(a)] });
		expect((await service.read()).order).toEqual([idOf(b), idOf(a), idOf(newer)]);
	});

	it('moving a course in "My order" does not change folders', async () => {
		const a = shelfCourse('Algebra');
		const b = shelfCourse('Biology');
		const { service } = setup([a, b]);
		const folder = await service.create('Maths');
		if (!folder.ok) throw new Error('setup: create should succeed');
		await service.addCourse(folder.folder.id, idOf(a));
		await service.move(idOf(b), 'top');
		expect((await service.read()).folders[0]?.courseIds).toEqual([idOf(a)]);
	});
});
