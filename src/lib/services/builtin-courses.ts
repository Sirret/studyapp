import type { BuiltinCourse, CourseGroup } from '#lib/content/builtin/index.ts';
import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { CourseId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { ImportService } from './import-service.ts';

/** One course in the "Try our courses" sheet. */
export interface BuiltinCourseView {
	id: string;
	title: string;
	description: string;
	/** The block it is listed under ("Little brother" or "Big brother"). */
	group: CourseGroup;
	/** Already on the shelf (added before, and not deleted since): it can't be added twice. */
	added: boolean;
}

/** What adding one built-in course did. */
export type BuiltinOutcome =
	{ kind: 'added'; courseId: CourseId } | { kind: 'already-added'; courseId: CourseId };

export interface BuiltinDeps {
	kv: Pick<KvRepo, 'get' | 'set'>;
	courses: { list(): Promise<readonly Course[]> };
	importer: Pick<ImportService, 'createCourse' | 'prepareImages' | 'preview' | 'commit'>;
	/** The bundled image file, as the student would attach it. */
	loadImage: (name: string) => Promise<Blob>;
}

/** The course a built-in one added, while it is still on the shelf. */
async function addedCourse(deps: BuiltinDeps, id: string): Promise<CourseId | undefined> {
	const courseId = (await deps.kv.get('builtinCourses'))?.[id];
	if (courseId === undefined) return undefined;
	const live = await deps.courses.list();
	return live.some((course) => course.id === courseId) ? courseId : undefined;
}

/**
 * The catalog with each course's "Added" state. A course the student deleted can be added again.
 *
 * @see BUILD_PLAN Decisions log "Built-in courses: my own packs, real import pipeline, added on request"
 */
export async function builtinCourseViews(
	deps: Pick<BuiltinDeps, 'kv' | 'courses'>,
	catalog: readonly BuiltinCourse[]
): Promise<BuiltinCourseView[]> {
	const added = (await deps.kv.get('builtinCourses')) ?? {};
	const live = new Set((await deps.courses.list()).map((course) => course.id));
	return catalog.map(({ id, title, description, group }) => {
		const courseId = added[id];
		return { id, title, description, group, added: courseId !== undefined && live.has(courseId) };
	});
}

/**
 * Adds one built-in course through the real import pipeline: a new course, its images prepared
 * as if attached, preview, commit (topics start unread). Any parse error, image that fails to
 * load or isn't found, or failed commit throws; kv `builtinCourses` is only set once it is saved.
 *
 */
export async function addBuiltinCourse(
	deps: BuiltinDeps,
	course: BuiltinCourse
): Promise<BuiltinOutcome> {
	const existing = await addedCourse(deps, course.id);
	if (existing) return { kind: 'already-added', courseId: existing };
	const sources = await Promise.all(
		course.images.map(async (name) => ({ name, blob: await deps.loadImage(name) }))
	);
	const prepared = await deps.importer.prepareImages(sources);
	if (prepared.errors.length > 0) throw new Error(`Images not read: ${prepared.errors.join('; ')}`);
	const created = await deps.importer.createCourse(course.title);
	const preview = await deps.importer.preview(created.id, await course.loadText(), prepared.images);
	if (preview.errors.length > 0) {
		const first = preview.errors[0];
		throw new Error(
			`${course.title}: ${preview.errors.length} import errors (line ${first?.line}: ${first?.message})`
		);
	}
	const committed = await deps.importer.commit(created.id, preview, new Map());
	if (!committed.ok) throw new Error(committed.error);
	const added = (await deps.kv.get('builtinCourses')) ?? {};
	await deps.kv.set('builtinCourses', { ...added, [course.id]: created.id });
	return { kind: 'added', courseId: created.id };
}

/** Adds the picked built-in courses one after another; returns the courses now on the shelf. */
export async function addBuiltinCourses(
	deps: BuiltinDeps,
	catalog: readonly BuiltinCourse[],
	ids: readonly string[]
): Promise<CourseId[]> {
	const courseIds: CourseId[] = [];
	for (const course of catalog.filter((entry) => ids.includes(entry.id))) {
		courseIds.push((await addBuiltinCourse(deps, course)).courseId);
	}
	return courseIds;
}
