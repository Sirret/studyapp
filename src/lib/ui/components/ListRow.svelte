<!--
	ListRow (DESIGN §6, §7): a list row with 12 px vertical padding, at least 44 px tall, and a 1 px
	`--line` divider between rows (not above the first). With `href` the whole row is the link.
	`trailing` holds meta or a button at the row's end. Put rows in a `<ul>` (default `li`) or any
	block (`tag="div"`).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		tag = 'li',
		href,
		trailing,
		children
	}: { tag?: 'li' | 'div'; href?: string; trailing?: Snippet; children: Snippet } = $props();
</script>

<svelte:element this={tag} class="list-row">
	{#if href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve()d hrefs -->
		<a class="main link" {href}>{@render children()}</a>
	{:else}
		<div class="main">{@render children()}</div>
	{/if}
	{#if trailing}<div class="trailing">{@render trailing()}</div>{/if}
</svelte:element>

<style>
	.list-row {
		display: flex;
		align-items: center;
		gap: var(--gap-md);
		min-height: var(--touch-min);
		list-style: none;
	}

	/* Between rows of the same list, not above the first. */
	:global(.list-row) + .list-row {
		border-top: var(--hairline) solid var(--line);
	}

	.main {
		flex: 1 1 auto;
		min-width: 0;
		padding: var(--gap-md) 0;
		color: var(--text);
		line-height: var(--leading-ui);
	}

	.link {
		align-self: stretch;
		display: flex;
		align-items: center;
		text-decoration: none;
	}

	.link:hover {
		text-decoration: underline;
	}

	.link:focus-visible {
		outline: var(--stroke) solid var(--accent);
		outline-offset: var(--size-px-2);
	}

	.trailing {
		flex: 0 0 auto;
		color: var(--text-soft);
		font-size: var(--type-caption-size);
	}
</style>
