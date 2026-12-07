<!--
	Diagram text editor (BUILD_PLAN §7.2): the diagram in the import grammar (`A -> B : label`, or
	one layer per line for a stack), a live drawing of what it reads, and the lines it can't read.
	It is the rows editor's "Text view" (UX_FIX_PASS B10): editing a box's name here makes a new
	box; renaming in Rows keeps its ID.
-->
<script lang="ts">
	import { previewDiagram, type DiagramKind } from '#lib/services/figure-edit.ts';
	import TextArea from '../primitives/TextArea.svelte';
	import DiagramFigure from './DiagramFigure.svelte';
	import { previewFigure } from './figure-geometry.ts';

	let {
		kind,
		title,
		text = $bindable()
	}: {
		kind: DiagramKind;
		title: string;
		text: string;
	} = $props();

	const preview = $derived(previewDiagram(kind, text));
	const figure = $derived(previewFigure(kind, title, preview));
</script>

<div class="editor" data-diagram-editor>
	<TextArea
		label={kind === 'stack'
			? 'Layers, top first, one per line'
			: 'Arrows, one per line: A -> B : label'}
		bind:value={text}
		rows={8}
		data-diagram-text
	/>
	{#if preview.errors.length > 0}
		<ul class="errors" aria-label="Lines that could not be read" data-diagram-errors>
			{#each preview.errors as error (error.line)}
				<li>Line {error.line}: {error.message}</li>
			{/each}
		</ul>
	{/if}
	{#if preview.nodes.length > 0}
		<DiagramFigure {figure} />
	{:else}
		<p class="empty">Nothing to draw yet.</p>
	{/if}
</div>

<style>
	.editor {
		display: grid;
		gap: var(--gap-md);
	}

	.errors {
		margin: 0;
		padding-left: var(--gap-xl);
		color: var(--wrong);
		font-size: var(--type-small-size);
	}

	.empty {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
