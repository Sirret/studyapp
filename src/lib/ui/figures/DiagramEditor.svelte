<!--
	The diagram editor (UX_FIX_PASS B10; Decisions log "UX pass Q13", "UX pass 2f diagram rows"):
	rows by default, with a live drawing; "Text view" switches to the import grammar for advanced
	use and back (only once every line reads). Switching keeps each box's ID by its name, so a
	rename made in Rows keeps its cards and a rename typed in the text makes a new box. The screen
	saves what `current()` returns.
-->
<script lang="ts">
	import {
		draftFromText,
		previewDraft,
		textFromDraft,
		type DiagramDraft,
		type DraftProblem
	} from '#lib/services/figure-edit.ts';
	import Segmented from '../primitives/Segmented.svelte';
	import DiagramFigure from './DiagramFigure.svelte';
	import DiagramRows from './DiagramRows.svelte';
	import DiagramTextEditor from './DiagramTextEditor.svelte';
	import { previewFigure } from './figure-geometry.ts';

	let {
		title,
		draft = $bindable(),
		problems = [],
		newKey
	}: {
		title: string;
		draft: DiagramDraft;
		problems?: readonly DraftProblem[];
		newKey: () => string;
	} = $props();

	type View = 'rows' | 'text';
	const VIEWS = [
		{ value: 'rows', label: 'Rows' },
		{ value: 'text', label: 'Text view' }
	] as const;

	let view = $state<View>('rows');
	let text = $state('');
	let stuck = $state(false);
	const preview = $derived(previewDraft(draft));
	const figure = $derived(previewFigure(draft.kind, title, preview));

	/** Reads the Text view back into the rows; false while a line can't be read. */
	function readText(): boolean {
		const read = draftFromText(draft, text, newKey);
		stuck = read.draft === null;
		if (read.draft) draft = read.draft;
		return read.draft !== null;
	}

	function show(next: View): void {
		if (next === view) return;
		if (next === 'text') text = textFromDraft(draft);
		else if (!readText()) return;
		stuck = false;
		view = next;
	}

	/** The rows to save: in Text view, the text read back; null while it has unreadable lines. */
	export function current(): DiagramDraft | null {
		if (view === 'rows') return draft;
		return readText() ? draft : null;
	}
</script>

<div class="editor" data-diagram-editor-view={view}>
	<Segmented label="Edit as" options={VIEWS} value={view} onchange={show} />
	{#if view === 'rows'}
		<DiagramRows bind:draft {problems} {newKey} />
		{#if preview.nodes.length > 0}
			<DiagramFigure {figure} />
		{:else}
			<p class="note">Nothing to draw yet.</p>
		{/if}
	{:else}
		<p class="note">
			Renaming a box in the text makes a new box, and its cards start again; rename it in Rows to
			keep them.{draft.kind === 'flow' ? ' Box descriptions show only in Rows.' : ''}
		</p>
		<DiagramTextEditor kind={draft.kind} {title} bind:text />
		{#if stuck}<p class="problem" role="alert">Fix the lines in red first.</p>{/if}
	{/if}
</div>

<style>
	.editor {
		display: grid;
		gap: var(--gap-md);
	}

	.note,
	.problem {
		margin: 0;
		font-size: var(--type-small-size);
	}

	.note {
		color: var(--text-soft);
	}

	.problem {
		color: var(--wrong);
	}
</style>
