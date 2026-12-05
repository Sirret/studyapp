import { FOLDER_NAME_MAX } from '#lib/config/defaults.ts';
import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { ShelfFolder, ShelfState } from '#lib/db/schemas/kv.ts';
import { byName, moveInOrder, myOrder, type MoveDirection } from './course-order.ts';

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

/** The stored shelf over live courses: deleted courses dropped, "My order" filled in. */
interface Loaded {
	state: ShelfState;
	courses: Course[];
}

/** A trimmed folder name, or why it can't be used (another folder's name, ignoring case). */
export function checkFolderName(
	name: string,
	folders: readonly ShelfFolder[],
	self?: FolderId
): { ok: true; name: string } | { ok: false; problem: FolderNameProblem } {
	const trimmed = name.trim();
	if (trimmed.length === 0) return { ok: false, problem: 'empty' };
	if (trimmed.length > FOLDER_NAME_MAX) return { ok: false, problem: 'too-long' };
	const key = trimmed.toLowerCase();
	const taken = folders.some((folder) => folder.id !== self && folder.name.toLowerCase() === key);
	return taken ? { ok: false, problem: 'taken' } : { ok: true, name: trimmed };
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
		const { state, courses } = await this.load();
		const filed = new Set(state.folders.flatMap((folder) => folder.courseIds));
		const unfiled = byName(courses.filter((course) => !filed.has(course.id)));
		return {
			folders: state.folders,
			unfiled: unfiled.map((course) => course.id),
			order: state.order
		};
	}

	/** A new, empty folder at the end. The name is trimmed; refused when empty, too long or taken. */
	async create(name: string): Promise<FolderResult> {
		const { state } = await this.load();
		const checked = checkFolderName(name, state.folders);
		if (!checked.ok) return checked;
		const folder: ShelfFolder = {
			id: this.deps.newId() as FolderId,
			name: checked.name,
			courseIds: []
		};
		await this.save({ ...state, folders: [...state.folders, folder] });
		return { ok: true, folder };
	}

	/**
	 * Renames a folder (trimmed, same rules as `create`; the folder's own name in other case is
	 * allowed). An unknown folder id throws.
	 */
	async rename(folderId: FolderId, name: string): Promise<FolderResult> {
		const { state } = await this.load();
		const existing = state.folders.find((folder) => folder.id === folderId);
		if (!existing) throw new Error(`No folder ${folderId}`);
		const checked = checkFolderName(name, state.folders, folderId);
		if (!checked.ok) return checked;
		const folder = { ...existing, name: checked.name };
		await this.save(this.withFolder(state, folder));
		return { ok: true, folder };
	}

	/** Deletes a folder; its courses stay on the Shelf. An unknown id does nothing. */
	async remove(folderId: FolderId): Promise<void> {
		const { state } = await this.load();
		const folders = state.folders.filter((folder) => folder.id !== folderId);
		if (folders.length !== state.folders.length) await this.save({ ...state, folders });
	}

	/** Adds a course to the end of a folder; already in it, nothing changes. */
	async addCourse(folderId: FolderId, courseId: CourseId): Promise<void> {
		await this.change(folderId, (ids) => (ids.includes(courseId) ? ids : [...ids, courseId]));
	}

	/** Removes a course from one folder only (the link, never the course). */
	async removeCourse(folderId: FolderId, courseId: CourseId): Promise<void> {
		await this.change(folderId, (ids) => ids.filter((id) => id !== courseId));
	}

	/**
	 * The "Add to folder" checklist: the course ends up in exactly `folderIds` (added at the end of
	 * newly ticked folders, removed from unticked ones, its place kept in the others).
	 */
	async setFolders(courseId: CourseId, folderIds: readonly FolderId[]): Promise<void> {
		const { state, courses } = await this.load();
		if (!courses.some((course) => course.id === courseId)) return;
		const ticked = new Set(folderIds);
		const folders = state.folders.map((folder) => {
			const has = folder.courseIds.includes(courseId);
			if (ticked.has(folder.id) === has) return folder;
			const courseIds = has
				? folder.courseIds.filter((id) => id !== courseId)
				: [...folder.courseIds, courseId];
			return { ...folder, courseIds };
		});
		await this.save({ ...state, folders });
	}

	/** Moves a course in "My order" (menu: Move up / Move down / Move to top) and saves the order. */
	async move(courseId: CourseId, direction: MoveDirection): Promise<CourseId[]> {
		const { state } = await this.load();
		const order = moveInOrder(state.order, courseId, direction);
		await this.save({ ...state, order });
		return order;
	}

	/** Saves a whole "My order" (after a drag); ids not live are dropped, missing live ones appended. */
	async setOrder(order: readonly CourseId[]): Promise<CourseId[]> {
		const { state, courses } = await this.load();
		const saved = myOrder(courses, order).map((course) => course.id);
		await this.save({ ...state, order: saved });
		return saved;
	}

	/** Changes one folder's course list; an unknown folder or a course not on the shelf: nothing. */
	private async change(folderId: FolderId, edit: (ids: CourseId[]) => CourseId[]): Promise<void> {
		const { state, courses } = await this.load();
		const folder = state.folders.find((candidate) => candidate.id === folderId);
		if (!folder) return;
		const live = new Set(courses.map((course) => course.id));
		const courseIds = edit(folder.courseIds).filter((id) => live.has(id));
		await this.save(this.withFolder(state, { ...folder, courseIds }));
	}

	private withFolder(state: ShelfState, folder: ShelfFolder): ShelfState {
		const folders = state.folders.map((old) => (old.id === folder.id ? folder : old));
		return { ...state, folders };
	}

	private async load(): Promise<Loaded> {
		const stored = (await this.deps.kv.get('shelf')) ?? { folders: [], order: [] };
		const courses = await this.deps.courses.list();
		const live = new Set(courses.map((course) => course.id));
		const folders = stored.folders.map((folder) => ({
			...folder,
			courseIds: folder.courseIds.filter((id) => live.has(id))
		}));
		const order = myOrder(courses, stored.order).map((course) => course.id);
		return { state: { folders, order }, courses };
	}

	private async save(state: ShelfState): Promise<void> {
		await this.deps.kv.set('shelf', state);
	}
}
