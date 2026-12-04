import type { CourseId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import { compareText } from '#lib/engine/replay.ts';

/**
 * Courses most recently used first: the later of the course's own last change (`updatedAt`: an
 * import, an exam date) and the last session it was in; ties by name. The import screen lists
 * its courses this way (Decisions "UX fix: import course picker").
 */
export function recentFirst<C extends Pick<Course, 'id' | 'name' | 'updatedAt'>>(
	courses: readonly C[],
	lastSession: ReadonlyMap<CourseId, number>
): C[] {
	const used = (course: C): number => Math.max(course.updatedAt, lastSession.get(course.id) ?? 0);
	return [...courses].sort((a, b) => used(b) - used(a) || compareText(a.name, b.name));
}

/** The Shelf's sorts (UX_FIX_PASS B4): Nearest exam (the default), Recent, A–Z, My order. */
export type ShelfSort = 'exam' | 'recent' | 'name' | 'mine';

/** A "My order" move from a card's menu (the tap alternative to dragging). */
export type MoveDirection = 'up' | 'down' | 'top';

/**
 * Nearest exam first (the Shelf's default sort): exams from `today` on, soonest first; then exams
 * already past, most recent first; then courses with no exam date. Ties by name (`compareText`).
 *
 * @param today the student's local date, `YYYY-MM-DD`
 * @see UX_FIX_PASS B4; Decisions log "UX pass 2b shelf"
 */
export function nearestExam<C extends Pick<Course, 'id' | 'name' | 'examDate'>>(
	courses: readonly C[],
	today: string
): C[] {
	void courses;
	void today;
	throw new Error('not implemented');
}

/** A–Z by name (`compareText`), then by id so equal names keep one order. @see UX_FIX_PASS B4 */
export function byName<C extends Pick<Course, 'id' | 'name'>>(courses: readonly C[]): C[] {
	void courses;
	throw new Error('not implemented');
}

/**
 * "My order": courses in the stored `order` first, in that order (ids no longer on the shelf are
 * skipped); courses not in it are appended A–Z (a new course goes to the end).
 *
 * @see UX_FIX_PASS B4; DATA_MODEL §5 `shelf`
 */
export function myOrder<C extends Pick<Course, 'id' | 'name'>>(
	courses: readonly C[],
	order: readonly CourseId[]
): C[] {
	void courses;
	void order;
	throw new Error('not implemented');
}

/**
 * Moves one course in a full order: up or down by one place, or to the top. At the ends (up or
 * top on the first, down on the last) and for an id not in the order, the order is unchanged.
 * Returns a new array.
 *
 * @see UX_FIX_PASS B4
 */
export function moveInOrder(
	order: readonly CourseId[],
	courseId: CourseId,
	direction: MoveDirection
): CourseId[] {
	void order;
	void courseId;
	void direction;
	throw new Error('not implemented');
}
