<!--
	One book on the Shelf (UX_FIX_PASS B4): a BookCard with the exam line, today's plan, the work
	and reading lines, readiness (only with an exam date), one primary action (Start review when
	cards are due, else Open course) and the "…" menu: Colour, Add to folder, and in My order Move
	up / Move down / Move to top. On a desktop pointer the book can be dragged (DESIGN §7 BookCard):
	onto another book in My order, or onto a folder's shelf. The menu is the tap alternative.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { MoveDirection } from '#lib/services/course-order.ts';
	import BookCard from '../components/BookCard.svelte';
	import type { MenuItem } from '../components/menu-position.ts';
	import ReadinessMeter from '../components/ReadinessMeter.svelte';
	import { examLine, shelfLine, workLine } from '../home/home-text.ts';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';
	import type { ShelfBookView } from './shelf-view.ts';

	let {
		book,
		mine,
		moves,
		draggable,
		starting,
		onstart,
		oncolour,
		onfolders,
		onmove,
		ondropbook
	}: {
		book: ShelfBookView;
		/** "My order" is the sort: the menu offers the moves. */
		mine: boolean;
		moves: { up: boolean; down: boolean };
		/** A desktop pointer: the book can be dragged. */
		draggable: boolean;
		starting: boolean;
		onstart: () => void;
		oncolour: () => void;
		onfolders: () => void;
		onmove: (direction: MoveDirection) => void;
		/** Another book was dropped on this one (My order only). */
		ondropbook: (draggedId: string) => void;
	} = $props();

	const href = $derived(resolve('/course/[courseId]', { courseId: book.id }));
	/** Today's plan, only with an exam ahead (the exam line already says "No exam date"). */
	const planned = $derived(
		book.plannedMinutes === null ? 'Keep it fresh' : `${book.plannedMinutes} min today`
	);
	const menu = $derived<MenuItem[]>([
		{ id: 'colour', label: 'Colour', onselect: oncolour },
		{ id: 'folders', label: 'Add to folder', onselect: onfolders },
		...(mine
			? [
					{ id: 'up', label: 'Move up', onselect: () => onmove('up'), disabled: !moves.up },
					{ id: 'down', label: 'Move down', onselect: () => onmove('down'), disabled: !moves.down },
					{ id: 'top', label: 'Move to top', onselect: () => onmove('top'), disabled: !moves.up }
				]
			: [])
	]);
	let over = $state(false);

	function dragstart(event: DragEvent): void {
		event.dataTransfer?.setData('text/plain', book.id);
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	function dragover(event: DragEvent): void {
		if (!mine) return;
		event.preventDefault();
		over = true;
	}

	function drop(event: DragEvent): void {
		over = false;
		const dragged = event.dataTransfer?.getData('text/plain');
		if (!mine || !dragged) return;
		event.preventDefault();
		event.stopPropagation();
		ondropbook(dragged);
	}
</script>

<div
	class="book"
	class:over
	role="listitem"
	draggable={draggable ? 'true' : undefined}
	ondragstart={dragstart}
	ondragover={dragover}
	ondragleave={() => (over = false)}
	ondrop={drop}
	data-book={book.name}
>
	<BookCard title={book.name} color={book.color} {href} exam={examLine(book)} {menu}>
		{#snippet progress()}
			<Stack gap="xs">
				{#if book.daysToExam !== null}
					<strong data-planned={book.name}>{planned}</strong>
				{/if}
				<span>{workLine(book)}</span>
				{#if book.reading}<span data-reading={book.name}>{shelfLine(book.reading)}</span>{/if}
				{#if book.daysToExam === null}
					<span data-no-exam-hint={book.name}>Set an exam date in Exam prep to get a plan.</span>
				{:else}
					<!-- Readiness means "ready for the exam", so only with an exam date. -->
					<ReadinessMeter percent={book.readiness * 100} />
				{/if}
			</Stack>
		{/snippet}
		{#snippet action()}
			{#if book.dueCards > 0}
				<Button full loading={starting} onclick={onstart} data-start={book.name}
					>Start review</Button
				>
			{:else}
				<Button full {href}>Open course</Button>
			{/if}
		{/snippet}
	</BookCard>
</div>

<style>
	.book {
		min-width: 0;
		border-radius: var(--r-md);
	}

	.book.over {
		outline: var(--focus-width) dashed var(--accent);
		outline-offset: var(--focus-offset);
	}

	.book[draggable='true'] {
		cursor: grab;
	}
</style>
