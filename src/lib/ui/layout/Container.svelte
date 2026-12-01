<!--
	Container (DESIGN §10): the page container, at most 1180 px wide and centred in the space next
	to the Sidebar, with the page gutters (16 px phone, 24 px from tablet). Layout only.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="container">{@render children()}</div>

<style>
	.container {
		box-sizing: border-box;
		width: 100%;
		max-width: var(--page-container);
		margin-inline: auto;
		padding-inline: var(--screen-gutter);
	}
</style>
