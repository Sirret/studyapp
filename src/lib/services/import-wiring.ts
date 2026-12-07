import { ContentStore } from '#lib/db/repos/content-store.ts';
import { DeviceRepo } from '#lib/db/repos/device-repo.ts';
import { KvRepo } from '#lib/db/repos/kv-repo.ts';
import { SessionRepo } from '#lib/db/repos/session-repo.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { CourseId } from '#lib/db/schemas/common.ts';
export {
	buildPrompt,
	IMAGES_TIP,
	PDF_TIP,
	promptGoal,
	VISIBLE_GOALS
} from '#lib/import/prompt-v2.ts';
export type { Intake, VisibleGoal } from '#lib/import/prompt-v2.ts';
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
 * "Try our courses": adds the picked courses through the real import pipeline. A second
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
