<!--
	Import step 1, Course (UX_FIX_PASS B6): "New course" first and picked by default, with its name
	field under it; then the student's courses, most recently used first, and a search box when
	there are many. The page creates the new course when the student moves on.
	Decisions log "UX fix: import course picker", "UX pass 2e-4 import steps".
-->
<script lang="ts">
	import type { Course } from '#lib/db/schemas/course.ts';
	import { IMPORT_COURSE_SEARCH_OVER } from '#lib/config/defaults.ts';
	import SearchField from '../components/SearchField.svelte';
	import Stack from '../layout/Stack.svelte';
	import Input from '../primitives/Input.svelte';
	import RadioList from '../primitives/RadioList.svelte';
	import { filterCourses } from './import-steps.ts';

	let {
		courses,
		picked = $bindable(''),
		newCourseName = $bindable(''),
		onchange
	}: {
		/** Most recently used first. */
		courses: readonly Course[];
		/** The picked course's ID; '' = New course. */
		picked?: string;
		newCourseName?: string;
		onchange?: () => void;
	} = $props();

	let search = $state('');
	const shown = $derived(filterCourses(courses, search, picked));
	const options = $derived([
		{ value: '', label: 'New course' },
		...shown.map((course) => ({ value: course.id as string, label: course.name }))
	]);
</script>

<Stack gap="md">
	{#if courses.length > IMPORT_COURSE_SEARCH_OVER}
		<SearchField
			label="Search your courses"
			placeholder="Search your courses"
			bind:value={search}
		/>
	{/if}
	<RadioList legend="Where do these notes go?" hideLegend {options} bind:value={picked} {onchange}>
		{#snippet after(value)}
			{#if value === ''}
				<Input label="Course name" bind:value={newCourseName} maxlength={120} />
			{/if}
		{/snippet}
	</RadioList>
	{#if search.trim() !== '' && shown.length === 0}
		<p class="hint" role="status">No course matches “{search.trim()}”.</p>
	{/if}
</Stack>

<style>
	.hint {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
