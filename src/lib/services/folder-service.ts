import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { ShelfFolder } from '#lib/db/schemas/kv.ts';
import type { MoveDirection } from './course-order.ts';

/** Why a folder name was refused: blank after trimming, over `FOLDER_NAME_MAX`, or already used. */
export type FolderNameProblem = 'empty' | 'too-long' | 'taken';

/** A create or rename: the saved folder, or why the name was refused (nothing saved). */
export type FolderResult =
	{ ok: true; folder: ShelfFolder } | { ok: false; problem: FolderNameProblem };

/**
 * The Shelf's folders as read: live courses only (deleted ones dropped), and the live courses in
 * no folder ("All courses", shown last so nothing disappears), A–Z.
 */
export interface ShelfFolders {
	folders: ShelfFolder[];
	unfiled: CourseId[];
	/** "My order" over every live course: stored order first, new courses appended A–Z. */
	order: CourseId[];
}

export interface FolderServiceDeps {
	kv: Pick<KvRepo, 'get' | 'set'>;
	courses: { list(): Promise<Course[]> };
	/** New folder ids; `crypto.randomUUID` in the app. */
	newId: () => string;
}

/**
 * Shelf folders and "My order" (UX_FIX_PASS Part C, B4), kept in kv `shelf`. A course can be in
 * several folders or none. Deleting or renaming a folder never touches courses, cards or history;
 * removing a course from a folder only removes the link; a deleted course leaves every folder
 * (dropped when read, and from what is saved next).
 *
 * @see DATA_MODEL §5 `shelf`; Decisions log "UX pass Q6", "UX pass 2b shelf"
 */
export class FolderService {
	constructor(private readonly deps: FolderServiceDeps) {}

	/** The folders, the unfiled courses and "My order", over live courses only. */
	async read(): Promise<ShelfFolders> {
		throw new Error('not implemented');
	}

	/** A new, empty folder at the end. The name is trimmed; refused when empty, too long or taken. */
	async create(name: string): Promise<FolderResult> {
		void name;
		throw new Error('not implemented');
	}

	/**
	 * Renames a folder (trimmed, same rules as `create`; the folder's own name in other case is
	 * allowed). An unknown folder id throws.
	 */
	async rename(folderId: FolderId, name: string): Promise<FolderResult> {
		void folderId;
		void name;
		throw new Error('not implemented');
	}

	/** Deletes a folder; its courses stay on the Shelf. An unknown id does nothing. */
	async remove(folderId: FolderId): Promise<void> {
		void folderId;
		throw new Error('not implemented');
	}

	/** Adds a course to the end of a folder; already in it, nothing changes. */
	async addCourse(folderId: FolderId, courseId: CourseId): Promise<void> {
		void folderId;
		void courseId;
		throw new Error('not implemented');
	}

	/** Removes a course from one folder only (the link, never the course). */
	async removeCourse(folderId: FolderId, courseId: CourseId): Promise<void> {
		void folderId;
		void courseId;
		throw new Error('not implemented');
	}

	/**
	 * The "Add to folder" checklist: the course ends up in exactly `folderIds` (added at the end of
	 * newly ticked folders, removed from unticked ones, its place kept in the others).
	 */
	async setFolders(courseId: CourseId, folderIds: readonly FolderId[]): Promise<void> {
		void courseId;
		void folderIds;
		throw new Error('not implemented');
	}

	/** Moves a course in "My order" (menu: Move up / Move down / Move to top) and saves the order. */
	async move(courseId: CourseId, direction: MoveDirection): Promise<CourseId[]> {
		void courseId;
		void direction;
		throw new Error('not implemented');
	}

	/** Saves a whole "My order" (after a drag); ids not live are dropped, missing live ones appended. */
	async setOrder(order: readonly CourseId[]): Promise<CourseId[]> {
		void order;
		throw new Error('not implemented');
	}
}
