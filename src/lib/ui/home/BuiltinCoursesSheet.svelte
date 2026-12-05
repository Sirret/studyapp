<!--
	"Try our courses" (Decisions log "Try our courses replaces Built-in courses; nothing pre-ticked"):
	our courses as checklist rows, none ticked when the sheet opens; the student ticks the ones they
	need and taps Add. A course already on the shelf shows "Added" and can't be picked. "Add all" is
	the secondary action. Opened from Welcome and the Shelf. `courses` is null while the list loads.
-->
<script lang="ts">
	import { untrack } from 'svelte';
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

	const ticked = new SvelteSet<string>();
	const addable = $derived((courses ?? []).filter((course) => !course.added).map((c) => c.id));
	const picked = $derived(addable.filter((id) => ticked.has(id)));

	// Each opening starts with nothing ticked: the student chooses.
	$effect(() => {
		if (open) untrack(() => ticked.clear());
	});

	function toggle(id: string): void {
		if (ticked.has(id)) ticked.delete(id);
		else ticked.add(id);
	}
</script>

<Sheet bind:open title="Try our courses">
	<Stack gap="md">
		{#if courses === null}
			<p class="muted">Loading the courses…</p>
		{:else}
			<ul class="list" aria-label="Our courses">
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
		{#if addable.length > 1}
			<Button
				full
				variant="secondary"
				disabled={adding}
				onclick={() => onadd(addable)}
				data-add-all-builtin>Add all {addable.length}</Button
			>
		{/if}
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
