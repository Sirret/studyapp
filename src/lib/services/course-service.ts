import type { ContentStore } from '#lib/db/repos/content-store.ts';
import type { CourseColor, CourseId } from '#lib/db/schemas/common.ts';
import type { Logger } from '#lib/log/logger.ts';

/**
 * Course housekeeping for screens: a course's book colour, and trashing a course and everything
 * in it.
 *
 * @see Decisions log (trash a course), "UX pass 2b shelf"
 */
export class CourseService {
	constructor(
		private readonly store: ContentStore,
		private readonly logger: Logger
	) {}

	/** Trashes the course, its topics, chunks, notes and cards (soft delete, one transaction). */
	async trash(courseId: CourseId): Promise<void> {
		await this.store.trashCourse(courseId);
		this.logger.info('course', 'trashed', { courseId });
	}

	/**
	 * Sets the course's book colour (the Shelf card menu's "Colour"); the colour is on the course
	 * record, so it syncs and exports with it. An unknown or trashed course throws.
	 *
	 * @see UX_FIX_PASS B4; DATA_MODEL §3.1
	 */
	async setColor(courseId: CourseId, color: CourseColor): Promise<void> {
		await this.store.courses.update(courseId, { color });
		this.logger.info('course', 'colour set', { courseId, color });
	}
}
