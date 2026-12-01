<!--
	PageGrid (DESIGN §10): the per-screen layouts inside the Container, with the 24 px grid gap.
	- `split`: one column on phones; from desktop a wider main column (3 : 2) beside a side column
	  (course page, Exam prep).
	- `even`: one column on phones; two equal columns from desktop (Home).
	- `cards`: `repeat(auto-fill, minmax(300px, 1fr))` (the Shelf: 1 column phone, 2 tablet, 3 at
	  ~1180).
	Each column stacks its children with the card gap. Layout only.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props =
		| { layout: 'cards'; children: Snippet }
		| { layout: 'split' | 'even'; main: Snippet; side: Snippet };

	let props: Props = $props();
</script>

{#if props.layout === 'cards'}
	<div class="grid cards">{@render props.children()}</div>
{:else}
	<div class="grid {props.layout}">
		<div class="column" data-column="main">{@render props.main()}</div>
		<div class="column" data-column="side">{@render props.side()}</div>
	</div>
{/if}

<style>
	.grid {
		display: grid;
		gap: var(--grid-gap);
		align-items: start;
		min-width: 0;
	}

	.column {
		display: grid;
		gap: var(--card-gap);
		align-content: start;
		min-width: 0;
	}

	/* min(100%, …): a card never overflows a phone narrower than the minimum. */
	.cards {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--book-card-min)), 1fr));
	}

	@media (--desktop) {
		/* minmax(0, …): a column never grows past its share to fit an input's intrinsic width. */
		.split {
			grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		}

		.even {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
