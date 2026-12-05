<!--
	"Add to folder" from a book's menu (UX_FIX_PASS Part C): a checklist of the folders, ticked
	where the course already is, plus "New folder" (it is ticked once made). Done in the pinned
	footer saves the ticks through `FolderService.setFolders` (the caller's `onsave`); unticking
	only removes the link, never the course.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
	import type { ShelfFolder } from '#lib/db/schemas/kv.ts';
	import type { FolderResult } from '#lib/services/folder-service.ts';
	import Sheet from '../components/Sheet.svelte';
	import Row from '../layout/Row.svelte';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';
	import Checkbox from '../primitives/Checkbox.svelte';
	import Input from '../primitives/Input.svelte';
	import { folderProblemText } from './shelf-view.ts';

	let {
		open = $bindable(false),
		course,
		courseId,
		folders,
		saving = false,
		oncreate,
		onsave
	}: {
		open?: boolean;
		course: string;
		courseId: CourseId;
		folders: readonly ShelfFolder[];
		saving?: boolean;
		oncreate: (name: string) => Promise<FolderResult>;
		onsave: (folderIds: FolderId[]) => void;
	} = $props();

	let ticked = $state<Record<string, boolean>>({});
	let name = $state('');
	let problem = $state<string | null>(null);

	// Reset only when the Sheet opens: a folder made here updates `folders` and must keep the ticks.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			ticked = Object.fromEntries(
				folders.map((folder) => [folder.id, folder.courseIds.includes(courseId)])
			);
			name = '';
			problem = null;
		});
	});

	async function create(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		const result = await oncreate(name);
		if (!result.ok) {
			problem = folderProblemText(result.problem);
			return;
		}
		ticked = { ...ticked, [result.folder.id]: true };
		name = '';
		problem = null;
	}

	function done(): void {
		onsave(folders.filter((folder) => ticked[folder.id]).map((folder) => folder.id));
	}
</script>

<Sheet bind:open title={`Folders for ${course}`}>
	<Stack gap="md">
		{#if folders.length === 0}
			<p class="soft">No folders yet. Make one below.</p>
		{:else}
			<fieldset>
				<legend>Put it in</legend>
				<Stack gap="xs">
					{#each folders as folder (folder.id)}
						<Checkbox
							bind:checked={
								() => ticked[folder.id] === true, (on) => (ticked = { ...ticked, [folder.id]: on })
							}
						>
							<span data-folder-choice={folder.name}>{folder.name}</span>
						</Checkbox>
					{/each}
				</Stack>
			</fieldset>
		{/if}
		<form class="new" onsubmit={create}>
			<Input label="New folder" bind:value={name} autocomplete="off" data-new-folder-name />
			<Button variant="secondary" type="submit" paw={false} data-create-folder>Add folder</Button>
		</form>
		{#if problem}<p class="problem" role="alert" data-folder-problem>{problem}</p>{/if}
	</Stack>
	{#snippet footer()}
		<Row gap="sm" justify="end">
			<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
			<Button loading={saving} onclick={done} data-save-folders>Done</Button>
		</Row>
	{/snippet}
</Sheet>

<style>
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend,
	.soft {
		margin: 0 0 var(--gap-sm);
		color: var(--text-soft);
	}

	.new {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: var(--gap-sm);
	}

	.new > :global(:first-child) {
		flex: 1 1 var(--book-card-min);
		min-width: 0;
	}

	.problem {
		margin: 0;
		color: var(--wrong);
		font-size: var(--type-small-size);
	}
</style>
