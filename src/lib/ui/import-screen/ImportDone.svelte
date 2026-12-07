<!--
	The import's Done step (BUILD_PLAN §10 row 8.5, UX_FIX_PASS B6). A reply that ended with @end:
	Start studying and Import more. One that stopped early or was cut: Paste the next reply, and the
	resume prompt when there is one. Then see all cards and, when the import flagged some, check
	the unsure cards. Image notes whose
	`box:` labels still need a place get a "Place N labels" link to the image editor. Moved out of the
	import page to keep it under the file-size limit (BUILD_PLAN §15).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CourseId } from '#lib/db/schemas/common.ts';
	import type { LabelsToPlace } from '#lib/services/import-service.ts';
	import { countOf } from '#lib/util/plural.ts';
	import ResumePrompt from './ResumePrompt.svelte';
	import Stack from '../layout/Stack.svelte';
	import Row from '../layout/Row.svelte';
	import Button from '../primitives/Button.svelte';

	let {
		courseId,
		flagged,
		toPlace = [],
		ended,
		resumePrompt = null,
		onImportMore
	}: {
		courseId: CourseId;
		flagged: boolean;
		toPlace?: readonly LabelsToPlace[];
		/** The reply ended with @end (`doneKind`). */
		ended: boolean;
		resumePrompt?: string | null;
		/** Back to an empty paste box, same course ("Import more" / "Paste the next reply"). */
		onImportMore: () => void;
	} = $props();

	const cardsHref = $derived(resolve('/course/[courseId]/cards', { courseId }));
</script>

{#if ended}
	<Row gap="sm">
		<Button href={resolve('/course/[courseId]', { courseId })} data-start-studying>
			Start studying
		</Button>
		<Button variant="secondary" onclick={onImportMore} data-import-more>Import more</Button>
	</Row>
{:else}
	<p class="hint">Your chatbot stopped before the end. Get the rest, then paste it here.</p>
	<Button onclick={onImportMore} data-paste-next>Paste the next reply</Button>
	{#if resumePrompt}<ResumePrompt prompt={resumePrompt} />{/if}
{/if}
<Row gap="sm">
	<Button variant="ghost" href={cardsHref} data-see-all-cards>See all cards</Button>
	{#if flagged}
		<Button variant="ghost" href={`${cardsHref}?filter=flagged`} data-check-flagged>
			Check the unsure cards
		</Button>
	{/if}
</Row>
{#if toPlace.length > 0}
	<Stack gap="xs">
		<span class="hint"
			>These pictures have labels without a place yet; until then they make no cards.</span
		>
		{#each toPlace as item (item.noteId)}
			<Button
				variant="secondary"
				href={resolve('/course/[courseId]/image/[noteId]', { courseId, noteId: item.noteId })}
				data-place-labels
			>
				Place {countOf(item.count, 'label')} · {item.name}
			</Button>
		{/each}
	</Stack>
{/if}

<style>
	.hint {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
