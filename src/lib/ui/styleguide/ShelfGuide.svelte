<!--
	Style-guide section for the Shelf (UX_FIX_PASS B4, Part C): a folder's shelf with its menu and
	a book (Start review / Open course, readiness only with an exam), an empty folder, and the
	Colour, Add to folder and New folder Sheets. Choices show below; nothing is stored. Dev only.
-->
<script lang="ts">
	import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
	import type { ShelfFolder } from '#lib/db/schemas/kv.ts';
	import type { CourseColor } from '#lib/design/tokens.ts';
	import type { FolderResult } from '#lib/services/folder-service.ts';
	import Row from '../layout/Row.svelte';
	import Button from '../primitives/Button.svelte';
	import ColourSheet from '../shelf/ColourSheet.svelte';
	import FolderNameSheet from '../shelf/FolderNameSheet.svelte';
	import FolderSheet from '../shelf/FolderSheet.svelte';
	import ShelfBook from '../shelf/ShelfBook.svelte';
	import ShelfSection from '../shelf/ShelfSection.svelte';
	import { checkFolderName } from '#lib/services/folder-service.ts';
	import type { ShelfBookView } from '../shelf/shelf-view.ts';
	import GuideRow from './GuideRow.svelte';
	import GuideSection from './GuideSection.svelte';

	const base = {
		unitsToLearn: 3,
		readiness: 0.4,
		updatedAt: 0,
		reading: undefined
	};
	let color = $state<CourseColor>('teal');
	const books = $derived<ShelfBookView[]>([
		{
			...base,
			id: 'guide-net' as CourseId,
			name: 'Networking',
			color,
			examDate: '2027-01-10',
			daysToExam: 12,
			plannedMinutes: 25,
			dueCards: 8
		},
		{
			...base,
			id: 'guide-db' as CourseId,
			name: 'Databases',
			color: 'brass',
			daysToExam: null,
			plannedMinutes: null,
			dueCards: 0
		}
	]);
	let folders = $state<ShelfFolder[]>([
		{ id: 'guide-f1' as FolderId, name: 'Year 2', courseIds: ['guide-net' as CourseId] }
	]);
	let chosen = $state('nothing yet');
	let colourOpen = $state(false);
	let foldersOpen = $state(false);
	let nameOpen = $state(false);

	async function create(name: string): Promise<FolderResult> {
		const checked = checkFolderName(name, folders);
		if (!checked.ok) return checked;
		const folder = {
			id: `guide-${folders.length + 1}` as FolderId,
			name: checked.name,
			courseIds: []
		};
		folders = [...folders, folder];
		chosen = `New folder · ${folder.name}`;
		return { ok: true, folder };
	}
</script>

<GuideSection id="shelf" title="Shelf: folder shelves, books and their Sheets" layer="Layer 8">
	<GuideRow label="Folder shelf: collapse button with the count, … menu (Rename, Delete folder)">
		<div class="full">
			<ShelfSection
				title="Year 2"
				total={books.length}
				folder
				onrename={() => (chosen = 'Rename · Year 2')}
				ondelete={() => (chosen = 'Delete folder · Year 2')}
			>
				{#each books as book (book.id)}
					<ShelfBook
						{book}
						mine
						moves={{ up: book.id !== 'guide-net', down: book.id === 'guide-net' }}
						draggable={false}
						starting={false}
						onstart={() => (chosen = `Start review · ${book.name}`)}
						oncolour={() => (colourOpen = true)}
						onfolders={() => (foldersOpen = true)}
						onmove={(direction) => (chosen = `Move ${direction} · ${book.name}`)}
						ondropbook={() => {}}
					/>
				{/each}
			</ShelfSection>
			<ShelfSection
				title="Empty folder"
				total={0}
				folder
				empty="Nothing here yet. Use a book’s … menu, then Add to folder."
			/>
			<p class="note" data-shelf-choice>Choice: {chosen}</p>
		</div>
	</GuideRow>
	<GuideRow label="Sheets: Colour, Add to folder, New folder (Save and Done pinned at the bottom)">
		<Row gap="sm">
			<Button variant="secondary" paw={false} onclick={() => (colourOpen = true)}>Colour</Button>
			<Button variant="secondary" paw={false} onclick={() => (foldersOpen = true)}
				>Add to folder</Button
			>
			<Button variant="secondary" paw={false} onclick={() => (nameOpen = true)}>New folder</Button>
		</Row>
	</GuideRow>
</GuideSection>

<ColourSheet
	bind:open={colourOpen}
	course="Networking"
	{color}
	onsave={(next) => {
		color = next;
		colourOpen = false;
	}}
/>
<FolderSheet
	bind:open={foldersOpen}
	course="Networking"
	courseId={'guide-net' as CourseId}
	{folders}
	oncreate={create}
	onsave={(ids) => {
		chosen = `Folders · ${ids.length}`;
		foldersOpen = false;
	}}
/>
<FolderNameSheet bind:open={nameOpen} title="New folder" onsave={create} />

<style>
	.full {
		display: grid;
		gap: var(--section-gap);
		width: 100%;
	}

	.note {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
