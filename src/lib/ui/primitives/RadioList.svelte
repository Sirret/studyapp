<!--
	RadioList (DESIGN §7): one choice from a short list, each option a full-width 44 px row with a
	real radio (a ring that fills with a dot), the label, and an optional hint line. A fieldset
	with a legend names the group. The chosen row also gets an accent border, so the state never
	relies on the dot alone. `value` '' = nothing picked yet. Used by the import's Course and Check
	steps (UX_FIX_PASS B6, Part D).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		legend,
		hideLegend = false,
		options,
		value = $bindable(''),
		onchange,
		after
	}: {
		legend: string;
		hideLegend?: boolean;
		options: readonly { value: string; label: string; hint?: string }[];
		value?: string;
		onchange?: (value: string) => void;
		/** Shown under the chosen option (e.g. the new course's name field). */
		after?: Snippet<[string]>;
	} = $props();

	const name = $props.id();
</script>

<fieldset class="radio-list">
	<legend class:hidden={hideLegend}>{legend}</legend>
	{#each options as option (option.value)}
		<label class="option">
			<input
				type="radio"
				{name}
				value={option.value}
				bind:group={value}
				onchange={() => onchange?.(option.value)}
			/>
			<span class="dot" aria-hidden="true"></span>
			<span class="text">
				<span>{option.label}</span>
				{#if option.hint}<span class="hint">{option.hint}</span>{/if}
			</span>
		</label>
		{#if after && option.value === value}{@render after(option.value)}{/if}
	{/each}
</fieldset>

<style>
	.radio-list {
		display: grid;
		gap: var(--gap-xs);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--gap-xs);
		padding: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}

	.hidden {
		position: absolute;
		width: var(--hairline);
		height: var(--hairline);
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.option {
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
		min-height: var(--touch-min);
		padding: var(--gap-xs) var(--gap-sm);
		border: var(--hairline) solid var(--line);
		border-radius: var(--r-sm);
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
	}

	.option:has(input:checked) {
		border-color: var(--accent);
		outline: var(--hairline) solid var(--accent);
	}

	.option:has(input:focus-visible) {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.dot {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--size-px-20);
		height: var(--size-px-20);
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-pill);
	}

	.dot::after {
		content: '';
		width: var(--size-px-10);
		height: var(--size-px-10);
		border-radius: var(--r-pill);
		background: var(--accent);
		opacity: 0;
	}

	input:checked + .dot {
		border-color: var(--accent);
	}

	input:checked + .dot::after {
		opacity: 1;
	}

	.text {
		display: grid;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.hint {
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
