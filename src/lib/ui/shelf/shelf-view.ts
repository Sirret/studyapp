/**
 * The Shelf's display rules (UX_FIX_PASS B4, Part C): the live title search, the four sorts and
 * the sections (one labelled shelf per folder, then "All courses" for courses in no folder).
 * Pure, so the route stays thin and the rules are unit-tested.
 *
 * @see UX_FIX_PASS B4, Part C; Decisions log "UX pass 2b shelf"
 */
import { FOLDER_NAME_MAX } from '#lib/config/defaults.ts';
import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
import type { ShelfFolder } from '#lib/db/schemas/kv.ts';
import type { FolderNameProblem } from '#lib/services/folder-service.ts';
import type { ShelfCourseView } from '#lib/services/home-service.ts';
import type { TodayCourseView } from '#lib/services/planner-types.ts';
import {
	byName,
	myOrder,
	nearestExam,
	recentFirst,
	type ShelfSort
} from '#lib/services/course-order.ts';

/** What the sorts need from a book on the Shelf. */
export interface ShelfBook {
	id: CourseId;
	name: string;
	examDate?: string;
	updatedAt: number;
}

/** A book card's data: today's plan for the course, its reading progress and what sorts need. */
export type ShelfBookView = Omit<TodayCourseView, 'examDate'> &
	ShelfBook & { reading: ShelfCourseView | undefined };

/** Joins today's plan with the shelf's reading progress, one book per planned course. */
export function shelfBooks(
	plan: readonly TodayCourseView[],
	shelf: readonly ShelfCourseView[]
): ShelfBookView[] {
	const reading = new Map(shelf.map((course) => [course.id, course]));
	return plan.map((course) => ({
		...course,
		examDate: course.examDate ?? undefined,
		updatedAt: reading.get(course.id)?.updatedAt ?? 0,
		reading: reading.get(course.id)
	}));
}

/** The sort picker's choices, in the order shown; Nearest exam is the default. */
export const SHELF_SORTS: readonly { value: ShelfSort; label: string }[] = [
	{ value: 'exam', label: 'Nearest exam' },
	{ value: 'recent', label: 'Recent' },
	{ value: 'name', label: 'A–Z' },
	{ value: 'mine', label: 'My order' }
];

/** What sorting and searching depend on besides the books. */
export interface ShelfViewOptions {
	sort: ShelfSort;
	query: string;
	/** The student's local date, `YYYY-MM-DD`. */
	today: string;
	/** Each course's latest session start (Recent). */
	lastSession: ReadonlyMap<CourseId, number>;
	/** "My order" over every live course (`FolderService.read().order`). */
	order: readonly CourseId[];
}

/** One labelled shelf: a folder, or "All courses" (`folderId: null`). */
export interface ShelfSection<B extends ShelfBook> {
	key: string;
	folderId: FolderId | null;
	title: string;
	/** The section's books that match the search, in the chosen sort. */
	books: B[];
	/** How many courses the section holds, search aside ("N courses"). */
	total: number;
	/** Whether to show it: while searching, only with a match; else folders always, "All courses" when not empty. */
	shown: boolean;
}

/** Case and accents ignored; every word of the query must be in the title. Blank matches all. */
export function matchesTitle(title: string, query: string): boolean {
	const fold = (text: string): string =>
		text
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.toLowerCase();
	const words = fold(query).split(/\s+/).filter(Boolean);
	const name = fold(title);
	return words.every((word) => name.includes(word));
}

/** The books in one of the Shelf's sorts. @see course-order.ts */
export function sortBooks<B extends ShelfBook>(
	books: readonly B[],
	options: Pick<ShelfViewOptions, 'sort' | 'today' | 'lastSession' | 'order'>
): B[] {
	switch (options.sort) {
		case 'exam':
			return nearestExam(books, options.today);
		case 'recent':
			return recentFirst(books, options.lastSession);
		case 'name':
			return byName(books);
		case 'mine':
			return myOrder(books, options.order);
	}
}

/**
 * The Shelf's sections: each folder (in its stored order), then "All courses" with the courses
 * in no folder. Each section lists its matching books in the chosen sort; a course in two folders
 * is in both.
 */
export function shelfSections<B extends ShelfBook>(
	books: readonly B[],
	shelf: { folders: readonly ShelfFolder[]; unfiled: readonly CourseId[] },
	options: ShelfViewOptions
): ShelfSection<B>[] {
	const searching = options.query.trim() !== '';
	const sorted = sortBooks(books, options).filter((book) => matchesTitle(book.name, options.query));
	const section = (
		key: string,
		folderId: FolderId | null,
		title: string,
		ids: readonly CourseId[]
	): ShelfSection<B> => {
		const members = new Set(ids);
		const inSection = sorted.filter((book) => members.has(book.id));
		const shown = searching ? inSection.length > 0 : folderId !== null || members.size > 0;
		return { key, folderId, title, books: inSection, total: members.size, shown };
	};
	return [
		...shelf.folders.map((folder) => section(folder.id, folder.id, folder.name, folder.courseIds)),
		section('all', null, 'All courses', shelf.unfiled)
	];
}

/** Which "My order" moves would change something for a course (the menu disables the rest). */
export function movesFor(
	order: readonly CourseId[],
	courseId: CourseId
): { up: boolean; down: boolean } {
	const at = order.indexOf(courseId);
	return { up: at > 0, down: at >= 0 && at < order.length - 1 };
}

/**
 * "My order" after dropping one book onto another (desktop drag): the dragged course takes the
 * target's place and the books between shift by one towards where it came from. Same course or
 * an unknown id: unchanged. Returns a new array.
 */
export function dropOnto(
	order: readonly CourseId[],
	dragged: CourseId,
	target: CourseId
): CourseId[] {
	const from = order.indexOf(dragged);
	const to = order.indexOf(target);
	if (from < 0 || to < 0 || from === to) return [...order];
	const next = order.filter((id) => id !== dragged);
	next.splice(to, 0, dragged);
	return next;
}

/** What a refused folder name says under the field. */
export function folderProblemText(problem: FolderNameProblem): string {
	switch (problem) {
		case 'empty':
			return 'Give the folder a name.';
		case 'too-long':
			return `Keep the name to ${FOLDER_NAME_MAX} characters or fewer.`;
		case 'taken':
			return 'You already have a folder with that name.';
	}
}

/** A local calendar date as `YYYY-MM-DD` (what exam dates are stored as). */
export function localDate(date: Date): string {
	const pad = (n: number): string => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
