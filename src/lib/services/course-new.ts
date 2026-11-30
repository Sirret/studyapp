import { DEFAULT_EXAM_FORMAT } from '#lib/config/defaults.ts';
import type { CourseRepo } from '#lib/db/repos/content-repos.ts';
import { nextBookColor } from '#lib/db/course-colors.ts';
import type { Course } from '#lib/db/schemas/course.ts';

/**
 * Creates an empty, active course with the default exam format and the first book colour no course uses (DESIGN §4.1). Used
 * by the import screen and by Manual mode, so both start a course the same way.
 *
 * @see DATA_MODEL §3.1
 */
export async function createEmptyCourse(courses: CourseRepo, name: string): Promise<Course> {
	const existing = await courses.list();
	return courses.create({
		name,
		status: 'active',
		examFormat: DEFAULT_EXAM_FORMAT,
		color: nextBookColor(existing.map((course) => course.color))
	});
}
