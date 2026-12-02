import { ContentStore } from '#lib/db/repos/content-store.ts';
import { DeviceRepo } from '#lib/db/repos/device-repo.ts';
import { KvRepo } from '#lib/db/repos/kv-repo.ts';
import { SessionRepo } from '#lib/db/repos/session-repo.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { CourseId } from '#lib/db/schemas/common.ts';
export { buildPrompt, GIVING_LABELS, IMAGES_TIP, PDF_TIP } from '#lib/import/prompt-v2.ts';
export type { Giving, Intake } from '#lib/import/prompt-v2.ts';
export type { BuiltinCourseView } from './builtin-courses.ts';
export { buildFixPrompt } from '#lib/import/fix-prompt.ts';
import { db, logger } from './app.ts';
import { recentFirst } from './course-order.ts';
import { ImportService } from './import-service.ts';
import { BUILTIN_COURSES, builtinImageUrl } from '#lib/content/builtin/index.ts';
import {
	addBuiltinCourses as addBuiltins,
	builtinCourseViews,
	type BuiltinCourseView,
	type BuiltinDeps
} from './builtin-courses.ts';
import { seedSampleCourse } from './sample-course.ts';
import { StorageGuard } from './storage-guard.ts';
import { WebImageEncoder } from './web-image-encoder.ts';

const newId = () => crypto.randomUUID();
const device = new DeviceRepo(db, newId);
const store = new ContentStore(db, {
	clock: () => Date.now(),
	newId,
	getDeviceId: () => device.getDeviceId()
});

/**
 * The import screen's service. A separate module so zod and fflate stay out of the app shell.
 *
 * @see CLAUDE.md rule 9
 */
export const importService = new ImportService(
	store,
	new WebImageEncoder(),
	newId,
	logger,
	new StorageGuard(typeof navigator === 'undefined' ? undefined : navigator.storage, logger)
);

const kv = new KvRepo(db);

let adding: Promise<CourseId | null> | null = null;

/**
 * Welcome's "Try a sample course": adds the built-in sample course when the student has no
 * courses. Resolves to its id, or `null` when nothing was added (courses already exist, or the
 * import failed, which is logged). A second tap while the first runs gets the same promise.
 *
 * @see sample-course.ts
 */
export function addSampleCourse(): Promise<CourseId | null> {
	adding ??= (async () => {
		try {
			const outcome = await seedSampleCourse({
				kv,
				courses: store.courses,
				importer: importService,
				loadText: async () => (await import('#lib/content/sample-course.ts')).SAMPLE_COURSE_REPLY
			});
			return outcome.kind === 'added' ? outcome.courseId : null;
		} catch (error: unknown) {
			logger.error('sample', 'sample course not added', { error: String(error) });
			return null;
		} finally {
			adding = null;
		}
	})();
	return adding;
}

/** Fetches a bundled image (served under the base path, precached for offline use). */
async function loadBuiltinImage(name: string): Promise<Blob> {
	const url = builtinImageUrl(name);
	if (!url) throw new Error(`No bundled image ${name}`);
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${name}: ${response.status}`);
	return response.blob();
}

const builtinDeps: BuiltinDeps = {
	kv,
	courses: store.courses,
	importer: importService,
	loadImage: loadBuiltinImage
};

/** The built-in courses, each marked "Added" when it is already on the shelf. */
export function builtinCourseList(): Promise<BuiltinCourseView[]> {
	return builtinCourseViews(builtinDeps, BUILTIN_COURSES);
}

let addingBuiltins: Promise<CourseId[]> | null = null;

/**
 * "Add my courses": adds the picked built-in courses through the real import pipeline. A second
 * tap while it runs gets the same promise. A failure is logged and rethrown for the sheet to show.
 *
 * @see builtin-courses.ts
 */
export function addBuiltinCourses(ids: readonly string[]): Promise<CourseId[]> {
	addingBuiltins ??= addBuiltins(builtinDeps, BUILTIN_COURSES, ids)
		.catch((error: unknown) => {
			logger.error('builtin', 'built-in courses not added', { error: String(error) });
			throw error;
		})
		.finally(() => {
			addingBuiltins = null;
		});
	return addingBuiltins;
}

/** The import screen's course list, most recently used first. */
export async function coursesRecentFirst(): Promise<Course[]> {
	const [courses, last] = await Promise.all([
		importService.listCourses(),
		new SessionRepo(db).lastStartedByCourse()
	]);
	return recentFirst(courses, last);
}
