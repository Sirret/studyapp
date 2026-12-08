<!--
	The study screen's Skip extras (Decisions log "Skip: leaves the session, no grade, no FSRS
	change"; DESIGN §7 Toast): the "Skipped" toast with Undo after each skip (`count` restarts its
	timer), and the S key on a laptop, which skips unless a field has focus (typing an "s" never
	skips).
-->
<script lang="ts">
	import Toast from '#lib/ui/components/Toast.svelte';
	import { isTypingTarget } from './feedback-text.ts';

	let {
		count,
		onskip,
		onundo,
		ondismiss
	}: {
		/** Skips so far; 0 hides the toast. */
		count: number;
		onskip: () => void;
		onundo: () => void;
		ondismiss: () => void;
	} = $props();

	function onkey(event: KeyboardEvent): void {
		if (event.key !== 's' && event.key !== 'S') return;
		if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
		event.preventDefault();
		onskip();
	}
</script>

<svelte:window onkeydown={onkey} />

{#if count > 0}
	{#key count}
		<Toast
			message="Skipped. It comes back next session."
			action="Undo"
			onaction={onundo}
			{ondismiss}
		/>
	{/key}
{/if}
