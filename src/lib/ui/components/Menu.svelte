<!--
	Menu (DESIGN §7): a 44 px "…" button that opens a short list of actions in touch-sized rows.
	The list is a popover in the top layer (cards with `overflow: hidden` don't clip it), placed by
	`menuPosition`. Esc, an outside tap or choosing an action closes it, and focus returns to the
	button; ↑/↓, Home and End move between actions. It is the tap alternative to every Shelf drag.
-->
<script lang="ts">
	import { Ellipsis } from '@lucide/svelte';
	import { menuPosition, type MenuItem } from './menu-position.ts';

	let { label, items }: { label: string; items: readonly MenuItem[] } = $props();

	const id = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let list: HTMLDivElement | undefined = $state();
	let open = $state(false);

	const px = (value: number | null) => (value === null ? 'auto' : `${value}px`);

	function place(): void {
		if (!button || !list) return;
		const at = menuPosition(
			button.getBoundingClientRect(),
			{ width: list.offsetWidth, height: list.offsetHeight },
			{ width: window.innerWidth, height: window.innerHeight }
		);
		list.style.inset = `${px(at.top)} ${px(at.right)} ${px(at.bottom)} ${px(at.left)}`;
	}

	function rows(): HTMLButtonElement[] {
		return list ? [...list.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:enabled')] : [];
	}

	/** Hidden until placed: the toggle event comes a task later, after a possible paint. */
	function onbeforetoggle(event: ToggleEvent): void {
		if (list && event.newState === 'open') list.style.visibility = 'hidden';
	}

	function ontoggle(event: ToggleEvent): void {
		open = event.newState === 'open';
		if (open) {
			place();
			if (list) list.style.visibility = '';
			rows()[0]?.focus();
		} else if (list?.contains(document.activeElement) || document.activeElement === document.body) {
			button?.focus();
		}
	}

	$effect(() => {
		if (!open) return;
		window.addEventListener('scroll', place, { capture: true, passive: true });
		window.addEventListener('resize', place);
		return () => {
			window.removeEventListener('scroll', place, { capture: true });
			window.removeEventListener('resize', place);
		};
	});

	function onkeydown(event: KeyboardEvent): void {
		const all = rows();
		const at = all.indexOf(document.activeElement as HTMLButtonElement);
		const next: Record<string, number> = {
			ArrowDown: (at + 1) % all.length,
			ArrowUp: (at - 1 + all.length) % all.length,
			Home: 0,
			End: all.length - 1
		};
		if (!(event.key in next) || all.length === 0) return;
		event.preventDefault();
		all[next[event.key] ?? 0]?.focus();
	}

	function choose(item: MenuItem): void {
		list?.hidePopover();
		button?.focus();
		item.onselect();
	}
</script>

<button
	bind:this={button}
	type="button"
	class="trigger"
	aria-label={label}
	aria-haspopup="menu"
	aria-expanded={open}
	aria-controls={id}
	popovertarget={id}
>
	<Ellipsis size={24} strokeWidth={2} aria-hidden={true} />
</button>
<div
	bind:this={list}
	{id}
	class="menu"
	role="menu"
	tabindex="-1"
	aria-label={label}
	popover="auto"
	{onbeforetoggle}
	{ontoggle}
	{onkeydown}
>
	{#each items as item (item.id)}
		<button
			type="button"
			role="menuitem"
			class="row"
			disabled={item.disabled}
			onclick={() => choose(item)}>{item.label}</button
		>
	{/each}
</div>

<style>
	.trigger {
		display: inline-grid;
		place-items: center;
		width: var(--touch-min);
		height: var(--touch-min);
		padding: 0;
		border: 0;
		border-radius: var(--r-full);
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	.trigger:hover,
	.trigger[aria-expanded='true'] {
		background: var(--surface-sunk);
	}

	.trigger:focus-visible,
	.row:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	.menu {
		position: fixed;
		min-width: var(--size-px-200);
		max-width: calc(100vw - 2 * var(--screen-gutter));
		margin: var(--gap-xs) 0;
		padding: var(--gap-xs) 0;
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-sm);
		background: var(--surface);
		box-shadow: var(--shadow-raised);
		color: var(--text);
	}

	.menu:popover-open {
		display: grid;
	}

	.row {
		min-height: var(--touch-min);
		padding: 0 var(--gap-lg);
		border: 0;
		background: transparent;
		color: inherit;
		font-family: var(--font-body);
		font-size: var(--type-body-size);
		font-weight: var(--type-body-weight);
		line-height: var(--leading-ui);
		text-align: start;
		cursor: pointer;
	}

	.row + .row {
		border-top: var(--hairline) solid var(--line);
	}

	.row:hover:enabled {
		background: var(--surface-sunk);
	}

	.row:disabled {
		color: var(--text-soft);
		cursor: default;
	}
</style>
