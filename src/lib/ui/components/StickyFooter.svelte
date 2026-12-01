<!--
	StickyFooter (DESIGN §7, §10 "A question fits"): holds a question's feedback and its button.
	When the question is taller than the screen it sticks to the bottom of the viewport, so the
	feedback and button stay visible. It has the page's paper background (so nothing shows through)
	and, while stuck, a line above it.
	It sits 1 px below the edge so an IntersectionObserver can tell when it is stuck.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
	let footer: HTMLDivElement | undefined = $state();
	let stuck = $state(false);

	$effect(() => {
		if (!footer) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				// Cut off at the bottom edge = stuck; cut off at the top = only scrolled past.
				stuck =
					entry !== undefined &&
					entry.intersectionRect.height > 0 &&
					entry.intersectionRect.bottom < entry.boundingClientRect.bottom;
			},
			// 0 as well: scrolling into view goes 0 → 0.99 and would cross no other threshold.
			{ threshold: [0, 1] }
		);
		observer.observe(footer);
		return () => observer.disconnect();
	});
</script>

<div bind:this={footer} class="sticky-footer" class:stuck data-stuck={stuck}>
	{@render children()}
</div>

<style>
	.sticky-footer {
		position: sticky;
		bottom: calc(var(--hairline) * -1);
		z-index: var(--z-sticky);
		display: grid;
		gap: var(--gap-md);
		padding-block: var(--gap-md) calc(var(--gap-md) + var(--hairline));
		border-top: var(--hairline) solid transparent;
		background: var(--bg);
	}

	.stuck {
		padding-bottom: calc(var(--gap-md) + var(--hairline) + env(safe-area-inset-bottom));
		border-top-color: var(--line-strong);
	}
</style>
