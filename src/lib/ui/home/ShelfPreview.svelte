<!--
	Home's shelf preview (DESIGN §10 Home, right column from 1024 px): up to HOME_SHELF_PREVIEW
	courses, nearest exam first (UX_FIX_PASS A2), as list rows (a small cover in the book colour, the title, topics and reading), then
	"All courses" to the Shelf. Light covers get the ink edge on paper, dark ones the lamp line.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { ArrowRight, BookOpen } from '@lucide/svelte';
	import { HOME_SHELF_PREVIEW } from '#lib/config/defaults.ts';
	import { LIGHT_COVERS } from '#lib/design/tokens.ts';
	import { nearestExam } from '#lib/services/course-order.ts';
	import type { ShelfCourseView } from '#lib/services/home-service.ts';
	import ListRow from '../components/ListRow.svelte';
	import SectionHeading from '../components/SectionHeading.svelte';
	import Button from '../primitives/Button.svelte';
	import Card from '../primitives/Card.svelte';
	import Icon from '../primitives/Icon.svelte';
	import { localDate } from '../shelf/shelf-view.ts';
	import { shelfLine } from './home-text.ts';

	let { courses }: { courses: ShelfCourseView[] } = $props();

	const shown = $derived(nearestExam(courses, localDate(new Date())).slice(0, HOME_SHELF_PREVIEW));
	const more = $derived(courses.length > shown.length);
</script>

<section class="preview" aria-labelledby="shelf">
	<SectionHeading title="Your shelf" id="shelf">
		{#snippet action()}
			<Button variant="ghost" href={resolve('/import')}>+ Add</Button>
		{/snippet}
	</SectionHeading>
	<Card>
		<ul class="list">
			{#each shown as course (course.id)}
				<ListRow href={resolve('/course/[courseId]', { courseId: course.id })}>
					<span class="row" data-shelf-course={course.name}>
						<span
							class="book"
							class:light={LIGHT_COVERS.includes(course.color)}
							style:--book={`var(--course-${course.color})`}
							style:--on-book={`var(--on-course-${course.color})`}
							aria-hidden="true"><Icon icon={BookOpen} /></span
						>
						<span class="text">
							<strong>{course.name}</strong>
							<span class="meta">{shelfLine(course)}</span>
						</span>
					</span>
					{#snippet trailing()}<Icon icon={ArrowRight} />{/snippet}
				</ListRow>
			{/each}
		</ul>
	</Card>
	<div>
		<Button variant="secondary" href={resolve('/courses')} data-all-courses>
			{more ? `All ${courses.length} courses` : 'All courses'}
		</Button>
	</div>
</section>

<style>
	.preview {
		display: grid;
		gap: var(--card-gap);
	}

	.list {
		margin: 0;
		padding: 0;
	}

	.row {
		display: flex;
		align-items: center;
		gap: var(--gap-md);
		min-width: 0;
	}

	.book {
		display: grid;
		flex: 0 0 auto;
		place-items: center;
		width: var(--touch-min);
		height: var(--touch-min);
		border: var(--lamp-line-border);
		border-radius: var(--r-sm);
		background: var(--book);
		color: var(--on-book);
	}

	.book.light {
		border: var(--hairline) solid var(--outline);
	}

	.text {
		display: grid;
		gap: var(--gap-2xs);
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.meta {
		color: var(--text-soft);
	}
</style>
