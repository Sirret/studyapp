<!--
	Eyebrow (DESIGN §5, §7): the one Courier Prime caps label of a card or section, 13 px bold,
	letter-spacing 0.06em, never more than about six words. Every other label is Literata sentence
	case. A Stamp or a mode door label already is its card's eyebrow (Decisions "UX pass Q5").
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { tag = 'p', children }: { tag?: 'p' | 'span' | 'h2' | 'h3'; children: Snippet } = $props();
</script>

<svelte:element this={tag} class="eyebrow">{@render children()}</svelte:element>

<style>
	.eyebrow {
		margin: 0;
		color: var(--text-soft);
		font-family: var(--font-label);
		font-size: var(--type-label-size);
		line-height: var(--type-caption-leading);
		font-weight: var(--type-label-weight);
		letter-spacing: var(--type-label-tracking);
		text-transform: uppercase;
	}
</style>
