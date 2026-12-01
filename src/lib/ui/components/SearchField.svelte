<!--
	SearchField (DESIGN §7): an Input with a search icon and a clear button; the bound `value`
	changes on every keystroke, so lists filter live. The clear button (44 px, named) shows only
	when there is text, and puts focus back in the field. Esc also clears.
-->
<script lang="ts">
	import { Search, X } from '@lucide/svelte';
	import Input from '../primitives/Input.svelte';

	let {
		label,
		hideLabel = true,
		placeholder,
		value = $bindable('')
	}: { label: string; hideLabel?: boolean; placeholder?: string; value?: string } = $props();

	let ref: HTMLInputElement | undefined = $state();

	function clear(): void {
		value = '';
		ref?.focus();
	}

	function onkeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape' && value !== '') {
			event.preventDefault();
			clear();
		}
	}
</script>

<div class="search">
	<Input
		type="search"
		{label}
		{hideLabel}
		{placeholder}
		enterkeyhint="search"
		bind:value
		bind:ref
		{onkeydown}
	>
		{#snippet leading()}
			<span class="glass" aria-hidden="true"><Search size={20} strokeWidth={2} /></span>
		{/snippet}
		{#snippet trailing()}
			{#if value !== ''}
				<button type="button" class="clear" aria-label="Clear search" onclick={clear}>
					<X size={20} strokeWidth={2} aria-hidden={true} />
				</button>
			{/if}
		{/snippet}
	</Input>
</div>

<style>
	.glass {
		display: inline-flex;
		color: var(--text-soft);
	}

	.clear {
		display: inline-grid;
		place-items: center;
		width: var(--touch-min);
		height: var(--touch-min);
		margin-right: calc(var(--gap-sm) * -1);
		padding: 0;
		border: 0;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--text-soft);
		cursor: pointer;
	}

	.clear:hover {
		color: var(--text);
	}

	.clear:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: calc(var(--focus-offset) * -1);
	}

	/* The browser's own clear button would double ours. */
	.search :global(input[type='search']::-webkit-search-cancel-button) {
		appearance: none;
	}
</style>
