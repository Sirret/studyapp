<!--
	One labelled shelf (UX_FIX_PASS Part C): a folder, or "All courses" for the courses in no
	folder. The heading is the collapse button (with "N courses"); a folder also has a "…" menu
	(Rename, Delete folder). The books sit in the Shelf grid (A2: one column on a phone, two on a
	tablet, three at ~1180 px). A folder's shelf takes a book dropped on it (desktop drag).
-->
<script lang="ts">
	import { ChevronDown } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { countOf } from '#lib/util/plural.ts';
	import Menu from '../components/Menu.svelte';
	import type { MenuItem } from '../components/menu-position.ts';
	import Icon from '../primitives/Icon.svelte';

	let {
		title,
		total,
		folder = false,
		empty,
		onrename,
		ondelete,
		ondropbook,
		children
	}: {
		title: string;
		total: number;
		/** A folder (with its menu and as a drop target), not "All courses". */
		folder?: boolean;
		/** Shown in place of the books when the shelf has none to show. */
		empty?: string;
		onrename?: () => void;
		ondelete?: () => void;
		/** A book was dropped on this folder's shelf. */
		ondropbook?: (courseId: string) => void;
		children?: Snippet;
	} = $props();

	const id = $props.id();
	let over = $state(false);
	/** Collapsed shelves are not stored (Decisions "UX pass 2b shelf"). */
	let collapsed = $state(false);
	const menu = $derived<MenuItem[]>([
		...(onrename ? [{ id: 'rename', label: 'Rename', onselect: onrename }] : []),
		...(ondelete ? [{ id: 'delete', label: 'Delete folder', onselect: ondelete }] : [])
	]);

	function dragover(event: DragEvent): void {
		if (!folder || !ondropbook) return;
		event.preventDefault();
		over = true;
	}

	function drop(event: DragEvent): void {
		over = false;
		const courseId = event.dataTransfer?.getData('text/plain');
		if (!folder || !ondropbook || !courseId) return;
		event.preventDefault();
		ondropbook(courseId);
	}
</script>

<section
	class="shelf"
	class:over
	aria-labelledby={`${id}-title`}
	ondragover={dragover}
	ondragleave={() => (over = false)}
	ondrop={drop}
	data-shelf={title}
>
	<div class="head">
		<h2 id={`${id}-title`}>
			<button
				type="button"
				aria-expanded={!collapsed}
				aria-controls={`${id}-books`}
				onclick={() => (collapsed = !collapsed)}
			>
				<span class="chevron" class:collapsed aria-hidden="true"><Icon icon={ChevronDown} /></span>
				<span class="title">{title}</span>
				<span class="count">{countOf(total, 'course')}</span>
			</button>
		</h2>
		{#if folder && menu.length > 0}<Menu label={`More for the folder ${title}`} items={menu} />{/if}
	</div>
	<div id={`${id}-books`} hidden={collapsed}>
		{#if empty}
			<p class="empty">{empty}</p>
		{:else}
			<div class="grid" role="list">{@render children?.()}</div>
		{/if}
	</div>
</section>

<style>
	.shelf {
		display: grid;
		gap: var(--card-gap);
		min-width: 0;
		border-radius: var(--r-md);
	}

	.shelf.over {
		outline: var(--focus-width) dashed var(--accent);
		outline-offset: var(--focus-offset);
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--gap-sm);
		border-bottom: var(--hairline) solid var(--line);
	}

	h2 {
		flex: 1 1 auto;
		min-width: 0;
		margin: 0;
	}

	button {
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
		width: 100%;
		min-height: var(--touch-min);
		padding: 0;
		border: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	button:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	.chevron {
		display: inline-flex;
		transition: transform var(--dur-fast) var(--ease-out);
	}

	.chevron.collapsed {
		transform: rotate(-90deg);
	}

	.title {
		min-width: 0;
		font-family: var(--font-body);
		font-size: var(--type-heading-size);
		font-weight: var(--type-heading-weight);
		line-height: var(--leading-ui);
		overflow-wrap: anywhere;
	}

	.count {
		flex: 0 0 auto;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--book-card-min)), 1fr));
		gap: var(--grid-gap);
		align-items: start;
	}

	.empty {
		margin: 0;
		color: var(--text-soft);
	}

	@media (prefers-reduced-motion: reduce) {
		.chevron {
			transition: none;
		}
	}
</style>
