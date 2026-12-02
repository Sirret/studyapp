<!--
	"Add my courses" (Decisions log "Built-in courses: my own packs, real import pipeline, added on
	request"): the built-in courses as checklist rows, all ticked except those already on the shelf
	("Added", not tappable), then Add. Opened from Welcome and from the Shelf. `courses` is null
	while the list loads.
-->
<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { BuiltinCourseView } from '#lib/services/builtin-courses.ts';
	import { countOf } from '#lib/util/plural.ts';
	import ChecklistRow from '../components/ChecklistRow.svelte';
	import Sheet from '../components/Sheet.svelte';
	import StickyNote from '../components/StickyNote.svelte';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';

	let {
		open = $bindable(false),
		courses,
		adding,
		error = '',
		onadd
	}: {
		open?: boolean;
		courses: readonly BuiltinCourseView[] | null;
		adding: boolean;
		/** Why the last Add failed; empty when it didn't. */
		error?: string;
		onadd: (ids: string[]) => void;
	} = $props();

	const unticked = new SvelteSet<string>();
	const picked = $derived(
		(courses ?? []).filter((course) => !course.added && !unticked.has(course.id)).map((c) => c.id)
	);

	function toggle(id: string): void {
		if (unticked.has(id)) unticked.delete(id);
		else unticked.add(id);
	}
</script>

<Sheet bind:open title="Add my courses">
	<Stack gap="md">
		{#if courses === null}
			<p class="muted">Loading the courses…</p>
		{:else}
			<ul class="list" aria-label="Built-in courses">
				{#each courses as course (course.id)}
					<li data-builtin={course.id}>
						{#if course.added}
							<ChecklistRow title={course.title} state="done" label="Added" meta="Added" />
						{:else}
							{@const on = picked.includes(course.id)}
							<ChecklistRow
								title={course.title}
								state={on ? 'done' : 'todo'}
								label={on ? 'Ticked' : 'Not ticked'}
								onclick={() => toggle(course.id)}
							/>
						{/if}
						<p class="muted description">{course.description}</p>
					</li>
				{/each}
			</ul>
		{/if}
		{#if error}
			<StickyNote title="Those courses weren't added">{error}</StickyNote>
		{/if}
		<Button
			full
			loading={adding}
			disabled={picked.length === 0}
			onclick={() => onadd(picked)}
			data-add-builtin
		>
			{picked.length === 0 ? 'Add' : `Add ${countOf(picked.length, 'course')}`}
		</Button>
	</Stack>
</Sheet>

<style>
	.list {
		display: grid;
		gap: var(--gap-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.muted {
		margin: 0;
		color: var(--text-soft);
	}

	.description {
		padding-left: calc(var(--touch-min) + var(--gap-sm));
		font-size: var(--type-small-size);
	}
</style>
