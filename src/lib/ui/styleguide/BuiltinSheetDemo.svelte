<!--
	Style guide demo of "Try our courses" (BuiltinCoursesSheet): one course already added, nothing
	ticked when it opens; tap a row to tick it.
	Its own open state, so the light and the lamp-light pane each open their own sheet.
-->
<script lang="ts">
	import type { BuiltinCourseView } from '#lib/services/builtin-courses.ts';
	import BuiltinCoursesSheet from '../home/BuiltinCoursesSheet.svelte';
	import Button from '../primitives/Button.svelte';

	const COURSES: BuiltinCourseView[] = [
		{
			id: 'english',
			title: 'English Grammar',
			description: 'Nouns, plurals, pronouns and articles for younger students · 6 topics',
			group: 'little',
			added: false
		},
		{
			id: 'infosec',
			title: 'Information Security',
			description: 'Information Security and Ethical Hacking · 7 topics',
			group: 'big',
			added: true
		},
		{
			id: 'datacoms',
			title: 'Data Communications',
			description: 'Data Communication and Computer Networks · 5 topics',
			group: 'big',
			added: false
		},
		{
			id: 'database2',
			title: 'Database Systems II',
			description: 'Indexes, B+ trees, queries, normalization, transactions · 7 topics',
			group: 'big',
			added: false
		}
	];

	let open = $state(false);
</script>

<Button variant="secondary" onclick={() => (open = true)}>Try our courses</Button>
<BuiltinCoursesSheet bind:open courses={COURSES} adding={false} onadd={() => (open = false)} />
