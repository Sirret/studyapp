<!--
	A checked list's "The answer" (Decisions log "Long lists: name N of M; full list optional"):
	every item of the list, the missed ones first (✗, highlighted), then the named ones (✓), each
	group in note order.
-->
<script lang="ts">
	let { items, named }: { items: readonly string[]; named: readonly number[] } = $props();

	const rows = $derived.by(() => {
		const all = items.map((text, index) => ({ text, index, named: named.includes(index) }));
		return [...all.filter((row) => !row.named), ...all.filter((row) => row.named)];
	});
</script>

<div class="answer" data-list-answer>
	<span class="label">The answer</span>
	<ul>
		{#each rows as row (row.index)}
			<li class:missed={!row.named} data-answer-item={row.index} data-named={row.named}>
				<span class="mark" aria-hidden="true">{row.named ? '✓' : '✗'}</span>
				<span class="text">{row.text}</span>
				<span class="sr-only">{row.named ? '(named)' : '(missed)'}</span>
			</li>
		{/each}
	</ul>
</div>

<style>
	.answer {
		display: grid;
		gap: var(--gap-xs);
	}

	.label {
		color: var(--text-soft);
		font-family: var(--font-label);
		font-size: var(--type-label-size);
		font-weight: var(--type-label-weight);
		letter-spacing: var(--type-label-tracking);
		text-transform: uppercase;
	}

	ul {
		display: grid;
		gap: var(--gap-2xs);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: baseline;
		gap: var(--gap-sm);
		padding: var(--gap-2xs) var(--gap-sm);
		border-radius: var(--r-sm);
		color: var(--text);
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
	}

	.mark {
		color: var(--correct);
		font-weight: var(--type-strong-weight);
	}

	.missed {
		border: var(--border-width) dashed var(--wrong);
		background: var(--surface-sunk);
	}

	.missed .mark {
		color: var(--wrong);
	}

	.text {
		overflow-wrap: anywhere;
	}
</style>
