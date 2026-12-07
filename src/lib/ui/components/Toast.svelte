<!--
	Toast (Decisions log "Skip: leaves the session, no grade, no FSRS change"): a short line that
	confirms what just happened, with one action (e.g. "Skipped · Undo"). It sits in the page flow
	above the question, so it never covers the answer area or the sticky footer, and closes itself
	after `duration` ms (or when the action is used). Announced politely to screen readers.
-->
<script lang="ts">
	import { SKIP_TOAST_MS } from '#lib/config/defaults.ts';
	import Button from '../primitives/Button.svelte';

	let {
		message,
		action,
		onaction,
		ondismiss,
		duration = SKIP_TOAST_MS
	}: {
		message: string;
		action?: string;
		onaction?: () => void;
		ondismiss: () => void;
		duration?: number;
	} = $props();

	$effect(() => {
		const timer = setTimeout(ondismiss, duration);
		return () => clearTimeout(timer);
	});
</script>

<div class="toast" role="status" aria-live="polite" data-toast>
	<span class="message">{message}</span>
	{#if action && onaction}
		<Button variant="ghost" onclick={onaction} data-toast-action>{action}</Button>
	{/if}
</div>

<style>
	.toast {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--gap-md);
		min-height: var(--touch-min);
		padding: var(--gap-2xs) var(--gap-md);
		border: var(--border-width) solid var(--line-strong);
		border-radius: var(--r-md);
		background: var(--surface-sunk);
		color: var(--text);
		font-family: var(--font-body);
		font-size: var(--type-small-size);
		font-weight: var(--type-small-weight);
		animation: rise var(--dur-base) var(--ease-out);
	}

	.message {
		overflow-wrap: anywhere;
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(var(--rise-distance));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.toast {
			animation: none;
		}
	}
</style>
