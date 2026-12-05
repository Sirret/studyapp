<!--
	The Shelf's books (UX_FIX_PASS B4, Part C): search, sort and "New folder" above one labelled
	shelf per folder, then "All courses". Each book's menu opens the Colour or Add to folder Sheet,
	or moves it in My order; on a desktop pointer books can also be dragged (onto a book in My
	order, onto a folder's shelf). Every change is saved through the services, then `onchange`
	reloads the Shelf. The chosen sort and collapsed shelves are not stored (Decisions "UX pass 2b
	shelf").
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
	import type { ShelfFolder } from '#lib/db/schemas/kv.ts';
	import type { CourseColor } from '#lib/design/tokens.ts';
	import type { MoveDirection, ShelfSort } from '#lib/services/course-order.ts';
	import type { ShelfFolders } from '#lib/services/folder-service.ts';
	import ConfirmDialog from '../components/ConfirmDialog.svelte';
	import SearchField from '../components/SearchField.svelte';
	import Button from '../primitives/Button.svelte';
	import Select from '../primitives/Select.svelte';
	import ColourSheet from './ColourSheet.svelte';
	import FolderNameSheet from './FolderNameSheet.svelte';
	import FolderSheet from './FolderSheet.svelte';
	import ShelfBook from './ShelfBook.svelte';
	import ShelfSection from './ShelfSection.svelte';
	import {
		dropOnto,
		localDate,
		movesFor,
		SHELF_SORTS,
		shelfSections,
		type ShelfBookView
	} from './shelf-view.ts';

	let {
		books,
		shelf,
		lastSession,
		onchange
	}: {
		books: ShelfBookView[];
		shelf: ShelfFolders;
		lastSession: ReadonlyMap<CourseId, number>;
		onchange: () => Promise<void>;
	} = $props();

	let sort = $state<ShelfSort | undefined>('exam');
	let query = $state('');
	let book = $state<ShelfBookView | null>(null);
	let colourOpen = $state(false);
	let foldersOpen = $state(false);
	let saving = $state(false);
	let naming = $state<ShelfFolder | null>(null);
	let nameOpen = $state(false);
	let deleting = $state<ShelfFolder | null>(null);
	let deleteOpen = $state(false);
	let starting = $state<string | null>(null);
	let pointer = $state(false);

	const today = localDate(new Date());
	const mine = $derived(sort === 'mine');
	const sections = $derived(
		shelfSections(books, shelf, {
			sort: sort ?? 'exam',
			query,
			today,
			lastSession,
			order: shelf.order
		})
	);
	const nothingFound = $derived(query.trim() !== '' && sections.every((s) => !s.shown));

	$effect(() => {
		const fine = matchMedia('(hover: hover) and (pointer: fine)');
		pointer = fine.matches;
		const update = (): void => void (pointer = fine.matches);
		fine.addEventListener('change', update);
		return () => fine.removeEventListener('change', update);
	});

	async function folders() {
		return (await import('#lib/services/study-wiring.ts')).folderService;
	}

	/** Runs one change, then reloads the Shelf. */
	async function change(run: () => Promise<unknown>): Promise<void> {
		saving = true;
		try {
			await run();
			await onchange();
		} finally {
			saving = false;
		}
	}

	async function start(course: ShelfBookView): Promise<void> {
		starting = course.id;
		try {
			const services = await import('#lib/services/study-wiring.ts');
			const view = await services.coursePlanService.startReview(course.id);
			const study = resolve('/study/[sessionId]', { sessionId: view.sessionId });
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query
			await goto(`${study}?back=${encodeURIComponent(resolve('/courses'))}`);
		} finally {
			starting = null;
		}
	}

	async function saveColour(color: CourseColor): Promise<void> {
		const course = book;
		if (!course) return;
		const { courseService } = await import('#lib/services/study-wiring.ts');
		await change(() => courseService.setColor(course.id, color));
		colourOpen = false;
	}

	async function saveFolders(folderIds: FolderId[]): Promise<void> {
		const course = book;
		if (!course) return;
		const service = await folders();
		await change(() => service.setFolders(course.id, folderIds));
		foldersOpen = false;
	}

	async function createFolder(name: string) {
		const result = await (await folders()).create(name);
		if (result.ok) await onchange();
		return result;
	}

	async function saveName(name: string) {
		const service = await folders();
		const result = naming ? await service.rename(naming.id, name) : await service.create(name);
		if (result.ok) await onchange();
		return result;
	}

	async function move(courseId: CourseId, direction: MoveDirection): Promise<void> {
		const service = await folders();
		await change(() => service.move(courseId, direction));
	}

	async function dropOnBook(dragged: string, target: CourseId): Promise<void> {
		const service = await folders();
		await change(() => service.setOrder(dropOnto(shelf.order, dragged as CourseId, target)));
	}

	async function dropOnFolder(folderId: FolderId, courseId: string): Promise<void> {
		const service = await folders();
		await change(() => service.addCourse(folderId, courseId as CourseId));
	}

	async function deleteFolder(): Promise<void> {
		const folder = deleting;
		if (!folder) return;
		const service = await folders();
		await change(() => service.remove(folder.id));
		deleteOpen = false;
	}

	function openFor(course: ShelfBookView, sheet: 'colour' | 'folders'): void {
		book = course;
		if (sheet === 'colour') colourOpen = true;
		else foldersOpen = true;
	}

	function nameFolder(folder: ShelfFolder | null): void {
		naming = folder;
		nameOpen = true;
	}

	const folderOf = (id: FolderId | null): ShelfFolder | undefined =>
		shelf.folders.find((folder) => folder.id === id);
</script>

<div class="tools">
	<div class="search">
		<SearchField label="Search your courses" placeholder="Search by title" bind:value={query} />
	</div>
	<div class="sort"><Select label="Sort" bind:value={sort} options={SHELF_SORTS} /></div>
	<Button variant="secondary" paw={false} onclick={() => nameFolder(null)} data-new-folder
		>New folder</Button
	>
</div>

{#if nothingFound}
	<p class="soft" data-no-match>No course matches “{query.trim()}”.</p>
{/if}

{#each sections as section (section.key)}
	{#if section.shown}
		{@const folder = folderOf(section.folderId)}
		<ShelfSection
			title={section.title}
			total={section.total}
			folder={folder !== undefined}
			empty={section.books.length === 0
				? 'Nothing here yet. Use a book’s … menu, then Add to folder.'
				: undefined}
			onrename={folder ? () => nameFolder(folder) : undefined}
			ondelete={folder
				? () => {
						deleting = folder;
						deleteOpen = true;
					}
				: undefined}
			ondropbook={folder && pointer ? (id) => dropOnFolder(folder.id, id) : undefined}
		>
			{#each section.books as course (course.id)}
				<ShelfBook
					book={course}
					{mine}
					moves={movesFor(shelf.order, course.id)}
					draggable={pointer}
					starting={starting === course.id}
					onstart={() => start(course)}
					oncolour={() => openFor(course, 'colour')}
					onfolders={() => openFor(course, 'folders')}
					onmove={(direction) => move(course.id, direction)}
					ondropbook={(dragged) => dropOnBook(dragged, course.id)}
				/>
			{/each}
		</ShelfSection>
	{/if}
{/each}

{#if book}
	<ColourSheet
		bind:open={colourOpen}
		course={book.name}
		color={book.color}
		{saving}
		onsave={saveColour}
	/>
	<FolderSheet
		bind:open={foldersOpen}
		course={book.name}
		courseId={book.id}
		folders={shelf.folders}
		{saving}
		oncreate={createFolder}
		onsave={saveFolders}
	/>
{/if}
<FolderNameSheet
	bind:open={nameOpen}
	title={naming ? `Rename ${naming.name}` : 'New folder'}
	name={naming?.name ?? ''}
	onsave={saveName}
/>
<ConfirmDialog
	bind:open={deleteOpen}
	title={`Delete the folder ${deleting?.name ?? ''}?`}
	confirmLabel="Delete folder"
	busy={saving}
	onconfirm={() => void deleteFolder()}
>
	<p>Its courses stay on your shelf, with all their cards and history.</p>
</ConfirmDialog>

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--gap-sm);
	}

	.search {
		flex: 1 1 var(--book-card-min);
		min-width: 0;
	}

	.sort {
		flex: 0 1 auto;
	}

	.soft {
		margin: 0;
		color: var(--text-soft);
	}
</style>
