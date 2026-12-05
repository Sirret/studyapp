<!--
	New folder, or Rename a folder (UX_FIX_PASS Part C): one name field, Save in the pinned footer.
	The caller saves through `FolderService` and returns its result; a refused name (blank, too
	long, already used) shows its sentence under the field and the Sheet stays open.
-->
<script lang="ts">
	import type { FolderResult } from '#lib/services/folder-service.ts';
	import Sheet from '../components/Sheet.svelte';
	import Row from '../layout/Row.svelte';
	import Button from '../primitives/Button.svelte';
	import Input from '../primitives/Input.svelte';
	import { folderProblemText } from './shelf-view.ts';

	let {
		open = $bindable(false),
		title,
		name = '',
		onsave
	}: {
		open?: boolean;
		title: string;
		/** The current name (Rename), or blank (New folder). */
		name?: string;
		onsave: (name: string) => Promise<FolderResult>;
	} = $props();

	let value = $state('');
	let problem = $state<string | null>(null);
	let saving = $state(false);

	$effect(() => {
		if (!open) return;
		value = name;
		problem = null;
	});

	async function save(event?: SubmitEvent): Promise<void> {
		event?.preventDefault();
		saving = true;
		try {
			const result = await onsave(value);
			if (result.ok) open = false;
			else problem = folderProblemText(result.problem);
		} finally {
			saving = false;
		}
	}
</script>

<Sheet bind:open {title}>
	<form onsubmit={save}>
		<Input label="Folder name" bind:value autocomplete="off" data-folder-name />
		{#if problem}<p class="problem" role="alert" data-folder-problem>{problem}</p>{/if}
	</form>
	{#snippet footer()}
		<Row gap="sm" justify="end">
			<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
			<Button loading={saving} onclick={() => save()} data-save-folder>Save</Button>
		</Row>
	{/snippet}
</Sheet>

<style>
	.problem {
		margin: var(--gap-xs) 0 0;
		color: var(--wrong);
		font-size: var(--type-small-size);
	}
</style>
