<!--
	"Try our courses" (Decisions log "Try our courses replaces Built-in courses; nothing pre-ticked"):
	our courses as checklist rows, none ticked when the sheet opens; the student ticks the ones they
	need and taps Add. A course already on the shelf shows "Added" and can't be picked. "Add all" is
	the secondary action. Opened from Welcome and the Shelf. `courses` is null while the list loads.
	The buttons sit in the Sheet's pinned footer, so they stay in reach while the list scrolls. Enter
	on a row adds instead of ticking: the ticked courses, or that row's course when none is ticked
	(Space still ticks). Courses are listed in two blocks, "Little brother" first, each under a
	plain centred label (text only).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { CourseGroup } from '#lib/content/builtin/index.ts';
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

	/** The blocks in the order shown, each with its label. */
	const GROUPS: readonly { id: CourseGroup; label: string }[] = [
		{ id: 'little', label: 'Little brother' },
		{ id: 'big', label: 'Big brother' }
	];

	let list: HTMLDivElement | undefined = $state();

	/** Enter on a row adds (the ticked courses, or that row's course when none is ticked). */
	function enterAdds(event: KeyboardEvent): void {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		if (adding) return;
		const row = event.target instanceof Element ? event.target.closest('[data-builtin]') : null;
		const focused = row?.getAttribute('data-builtin');
		const ids = picked.length > 0 ? picked : addable.filter((id) => id === focused);
		if (ids.length > 0) onadd(ids);
	}

	$effect(() => {
		if (!list) return;
		const element = list;
		element.addEventListener('keydown', enterAdds);
		return () => element.removeEventListener('keydown', enterAdds);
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
			<div class="groups" bind:this={list}>
				{#each GROUPS as group (group.id)}
					{@const members = courses.filter((course) => course.group === group.id)}
					{#if members.length > 0}
						<div class="group" data-group={group.id}>
							<p class="muted group-label">{group.label}</p>
							<ul class="list" aria-label={group.label}>
								{#each members as course (course.id)}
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
						</div>
					{/if}
				{/each}
			</div>
		{/if}
		{#if error}
			<StickyNote title="Those courses weren't added">{error}</StickyNote>
		{/if}
	</Stack>
	{#snippet footer()}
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
	{/snippet}
</Sheet>

<style>
	.groups,
	.group {
		display: grid;
		gap: var(--gap-md);
	}

	.group-label {
		text-align: center;
	}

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
