<!--
	The diagram editor screen (BUILD_PLAN §7.2; UX_FIX_PASS B10; Decisions log "UX pass Q13"): the
	diagram as rows (or the import grammar in Text view) with a live drawing. Saving keeps each
	row's node ID and arrow IDs by (from, to), so a renamed box and unchanged parts keep their
	cards. The services load lazily (CLAUDE.md rule 9).
-->
<script lang="ts">
	import { ArrowLeft } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import type { NoteId } from '#lib/db/schemas/common.ts';
	import { logger } from '#lib/services/app.ts';
	import type { DiagramDraft, DraftProblem } from '#lib/services/figure-edit.ts';
	import type { DiagramDoc } from '#lib/services/figure-wiring.ts';
	import EmptyState from '#lib/ui/components/EmptyState.svelte';
	import Hero from '#lib/ui/components/Hero.svelte';
	import StickyNote from '#lib/ui/components/StickyNote.svelte';
	import PawLoader from '#lib/ui/delight/PawLoader.svelte';
	import DiagramEditor from '#lib/ui/figures/DiagramEditor.svelte';
	import Screen from '#lib/ui/layout/Screen.svelte';
	import Stack from '#lib/ui/layout/Stack.svelte';
	import TopBar from '#lib/ui/layout/TopBar.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Icon from '#lib/ui/primitives/Icon.svelte';
	import { countOf } from '#lib/util/plural.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const noteId = $derived(data.noteId as NoteId);
	const cardsHref = $derived(
		`${resolve('/course/[courseId]/cards', { courseId: data.courseId })}?note=${data.noteId}`
	);

	let doc = $state.raw<DiagramDoc | null>(null);
	let missing = $state(false);
	let draft = $state<DiagramDraft>({ kind: 'stack', boxes: [], arrows: [] });
	let problems = $state.raw<DraftProblem[]>([]);
	let editor = $state<ReturnType<typeof DiagramEditor>>();
	let busy = $state(false);
	let message = $state('');
	let error = $state('');

	const service = async () => (await import('#lib/services/figure-wiring.ts')).diagramService;

	async function reload(): Promise<void> {
		try {
			const loaded = await (await service()).load(noteId);
			if (!loaded) return void (missing = true);
			doc = loaded;
			draft = loaded.draft;
		} catch (cause) {
			logger.error('diagram', 'editor not loaded', { error: String(cause) });
			missing = true;
		}
	}

	$effect(() => {
		void reload();
	});

	async function save(): Promise<void> {
		message = '';
		error = '';
		const rows = editor?.current();
		if (!rows) return void (error = 'Some lines could not be read.');
		busy = true;
		const saved = await (await service()).saveDraft(noteId, $state.snapshot(rows));
		busy = false;
		problems = saved.ok ? [] : (saved.error.problems ?? []);
		if (!saved.ok) return void (error = saved.error.message);
		message = `Saved: ${countOf(saved.value.cards, 'card')}.`;
		await reload();
	}
</script>

<svelte:head><title>Edit diagram</title></svelte:head>

<Screen>
	{#snippet top()}
		<TopBar title="Edit diagram">
			{#snippet leading()}
				<Button variant="ghost" size="icon" href={cardsHref} aria-label="Back to the cards">
					<Icon icon={ArrowLeft} size="nav" />
				</Button>
			{/snippet}
		</TopBar>
	{/snippet}

	{#if missing}
		<StickyNote title="This diagram can't be opened">
			It may have been deleted. Your other cards are safe.
			{#snippet actions()}<Button href={cardsHref}>All cards</Button>{/snippet}
		</StickyNote>
	{:else if doc === null}
		<EmptyState message="Opening the diagram…" companion={false}>
			{#snippet action()}<PawLoader />{/snippet}
		</EmptyState>
	{:else}
		<Stack gap="md">
			<Hero
				title={doc.name}
				subline="Edit the rows; the drawing follows. Renaming a box keeps its cards."
			/>
			<DiagramEditor
				bind:this={editor}
				title={doc.name}
				bind:draft
				{problems}
				newKey={() => crypto.randomUUID()}
			/>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			{#if message}<p class="saved" role="status" data-figure-saved>{message}</p>{/if}
			<Button full loading={busy} disabled={busy} onclick={save} data-figure-save>Save</Button>
			<Button full variant="ghost" href={cardsHref}>Done</Button>
		</Stack>
	{/if}
</Screen>

<style>
	.error,
	.saved {
		margin: 0;
		font-size: var(--type-small-size);
	}

	.error {
		color: var(--wrong);
	}

	.saved {
		color: var(--text-soft);
	}
</style>
