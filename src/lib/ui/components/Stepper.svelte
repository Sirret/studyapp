<!--
	Stepper (DESIGN §7): the import step indicator. "Step 2 of 5", then the step names with the
	current one bold (`aria-current="step"`). Earlier steps are link buttons back (`onback(index)`,
	0-based; the screen keeps its state, so nothing is lost going back); later steps are plain text.
	`current` is 0-based.
-->
<script lang="ts">
	let {
		steps,
		current,
		label = 'Steps',
		onback
	}: {
		steps: readonly string[];
		current: number;
		label?: string;
		onback?: (index: number) => void;
	} = $props();
</script>

<nav class="stepper" aria-label={label}>
	<p class="count">Step {current + 1} of {steps.length}</p>
	<ol>
		{#each steps as step, index (step)}
			<li class:done={index < current} class:now={index === current}>
				{#if index < current && onback}
					<button type="button" onclick={() => onback(index)}>{step}</button>
				{:else}
					<span aria-current={index === current ? 'step' : undefined}>{step}</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	.stepper {
		display: grid;
		gap: var(--gap-2xs);
	}

	.count {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-caption-size);
		line-height: var(--leading-ui);
	}

	ol {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--type-small-size);
		line-height: var(--leading-ui);
	}

	li {
		display: flex;
		align-items: center;
		color: var(--text-soft);
	}

	li + li::before {
		content: '›';
		padding: 0 var(--gap-xs);
		color: var(--text-soft);
	}

	.now {
		color: var(--text);
		font-weight: var(--weight-600);
	}

	button {
		min-height: var(--touch-min);
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: var(--size-px-3);
		cursor: pointer;
	}

	button:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	span {
		display: inline-flex;
		align-items: center;
		min-height: var(--touch-min);
	}
</style>
