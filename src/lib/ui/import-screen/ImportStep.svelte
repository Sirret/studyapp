<!--
	One step of the import screen (UX_FIX_PASS B6): the step's heading, its content, and its
	buttons at the bottom in a StickyFooter, so Next / Add stays in reach on a long Check step. The
	Stepper above it says "Step n of 5". When the student moves between steps (`focus`), focus goes
	to the heading, so a screen reader hears the new step.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import StickyFooter from '../components/StickyFooter.svelte';
	import Stack from '../layout/Stack.svelte';

	let {
		title,
		focus = false,
		note = '',
		children,
		actions
	}: {
		title: string;
		focus?: boolean;
		/** A line above the buttons saying why the main one waits (e.g. a topic still to choose). */
		note?: string;
		children: Snippet;
		actions?: Snippet;
	} = $props();

	let heading: HTMLHeadingElement | undefined = $state();

	$effect(() => {
		if (focus) heading?.focus();
	});
</script>

<section aria-label={title}>
	<Stack gap="md">
		<h2 bind:this={heading} tabindex="-1">{title}</h2>
		{@render children()}
		{#if actions}
			<StickyFooter>
				{#if note}<p class="note" role="status">{note}</p>{/if}
				{@render actions()}
			</StickyFooter>
		{/if}
	</Stack>
</section>

<style>
	h2 {
		margin: 0;
		color: var(--text-strong);
		font-family: var(--font-wordmark);
		font-size: var(--type-heading-size);
		font-weight: var(--type-heading-weight);
		line-height: var(--type-heading-leading);
		letter-spacing: var(--type-heading-tracking);
	}

	h2:focus {
		outline: none;
	}

	.note {
		margin: 0 0 var(--gap-xs);
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
