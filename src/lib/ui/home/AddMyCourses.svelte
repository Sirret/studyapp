<!--
	A button that opens "Add my courses" (BuiltinCoursesSheet) and adds the picked built-in courses
	through the import pipeline. The import code loads only when the sheet opens (CLAUDE.md rule 9).
	Used on Welcome and on the Shelf. Decisions log "Built-in courses: my own packs".
-->
<script lang="ts">
	import type { CourseId } from '#lib/db/schemas/common.ts';
	import type { BuiltinCourseView } from '#lib/services/builtin-courses.ts';
	import Button from '../primitives/Button.svelte';
	import BuiltinCoursesSheet from './BuiltinCoursesSheet.svelte';

	let {
		label = 'Add my courses',
		variant = 'secondary',
		full = false,
		onadded
	}: {
		label?: string;
		variant?: 'primary' | 'secondary' | 'ghost';
		full?: boolean;
		/** After the courses are saved (the sheet has closed). */
		onadded: (courseIds: CourseId[]) => void;
	} = $props();

	let open = $state(false);
	let courses = $state<BuiltinCourseView[] | null>(null);
	let adding = $state(false);
	let error = $state('');

	async function wiring() {
		return import('#lib/services/import-wiring.ts');
	}

	async function show(): Promise<void> {
		error = '';
		courses = null;
		open = true;
		try {
			courses = await (await wiring()).builtinCourseList();
		} catch (failure: unknown) {
			courses = [];
			error = `The list didn't load (${String(failure)}). Close this and try again.`;
		}
	}

	async function add(ids: string[]): Promise<void> {
		adding = true;
		error = '';
		try {
			const added = await (await wiring()).addBuiltinCourses(ids);
			open = false;
			onadded(added);
		} catch (failure: unknown) {
			error = `${failure instanceof Error ? failure.message : String(failure)}. Courses saved before the problem stay on your shelf.`;
			courses = await (await wiring()).builtinCourseList();
		} finally {
			adding = false;
		}
	}
</script>

<Button {variant} {full} onclick={show} data-add-my-courses>{label}</Button>
<BuiltinCoursesSheet bind:open {courses} {adding} {error} onadd={add} />
