<!--
	BookCard (DESIGN §4.1, §7): a Shelf book. A Card with a cover colour strip along the top, the
	course title as the card heading (a link to the course, not a pill), the exam line, progress,
	one primary action and a "…" Menu (Colour, Add to folder, Move up / down / to top). The colour
	is only a hint: the title, exam line and progress say everything in words. Light covers (brass,
	blush) get an ink edge on paper; dark covers get the lamp line in lamp-light.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { LIGHT_COVERS, type CourseColor } from '#lib/design/tokens.ts';
	import Card from '../primitives/Card.svelte';
	import type { MenuItem } from './menu-position.ts';
	import Menu from './Menu.svelte';

	let {
		title,
		color,
		href,
		exam,
		progress,
		action,
		menu = []
	}: {
		title: string;
		color: CourseColor;
		href?: string;
		exam: string;
		progress?: Snippet;
		action?: Snippet;
		menu?: readonly MenuItem[];
	} = $props();

	const light = $derived(LIGHT_COVERS.includes(color));
</script>

<Card tag="article" padding="none" label={title}>
	<div
		class="cover"
		class:light
		style:--cover={`var(--course-${color})`}
		data-cover={color}
		aria-hidden="true"
	></div>
	<div class="body">
		<div class="head">
			<h3>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve()d hrefs -->
				{#if href}<a {href}>{title}</a>{:else}{title}{/if}
			</h3>
			{#if menu.length > 0}<Menu label={`More for ${title}`} items={menu} />{/if}
		</div>
		<p class="exam">{exam}</p>
		{#if progress}<div class="progress">{@render progress()}</div>{/if}
		{#if action}<div class="action">{@render action()}</div>{/if}
	</div>
</Card>

<style>
	.cover {
		height: var(--cover-strip);
		border-bottom: var(--lamp-line-border);
		background: var(--cover);
	}

	.cover.light {
		border-bottom: var(--hairline) solid var(--outline);
	}

	.body {
		display: grid;
		gap: var(--gap-sm);
		padding: var(--card-padding);
	}

	.head {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--gap-sm);
	}

	h3 {
		flex: 1 1 auto;
		min-width: 0;
		margin: 0;
		padding-top: var(--gap-sm);
		font-family: var(--font-body);
		font-size: var(--type-heading-size);
		font-weight: var(--type-heading-weight);
		line-height: var(--leading-ui);
		overflow-wrap: anywhere;
	}

	a {
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	a:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	.exam,
	.progress {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
		line-height: var(--leading-ui);
	}

	.action {
		margin-top: var(--gap-xs);
	}
</style>
