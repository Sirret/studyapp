<!--
	The feedback under a checked answer (DESIGN §7 FeedbackPanel): right or wrong, what was
	expected, then the way on. Right: Continue. Wrong: Continue (the card moves on and comes back at
	most once in cleanup), "Try again now" (asked again at once), "I was right" on every typed format
	until used (`accepted` then holds the line saying what happened, and Continue goes on), and a
	quiet Skip. Never a loop: Continue is always there.
	@see Decisions log "Wrong answer: Continue moves on", "I was right on every typed format", "Skip"
-->
<script lang="ts">
	import type { ExerciseVerdict } from '#lib/services/study-types.ts';
	import FeedbackPanel from '#lib/ui/components/FeedbackPanel.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import { headingOf, revealOf } from './feedback-text.ts';

	let {
		verdict,
		accepted,
		canClaim,
		oncontinue,
		onretry,
		onclaim,
		onskip
	}: {
		verdict: ExerciseVerdict;
		accepted: string | null;
		/** A typed exercise: a wrong answer can be claimed with "I was right". */
		canClaim: boolean;
		oncontinue: () => void;
		onretry: () => void;
		onclaim: () => void;
		onskip: () => void;
	} = $props();

	const open = $derived(!verdict.correct && !accepted);
</script>

<FeedbackPanel
	correct={verdict.correct}
	reveal={revealOf(verdict)}
	heading={headingOf(verdict)}
	contrast={verdict.contrast}
	typo={verdict.typo}
	note={accepted ?? undefined}
>
	{#snippet actions()}
		<Button full size="session" onclick={oncontinue} data-next>Continue</Button>
		{#if open}
			<Button full variant="secondary" onclick={onretry} data-retry>Try again now</Button>
			{#if canClaim}
				<Button full variant="ghost" onclick={onclaim} data-claim>I was right</Button>
			{/if}
			<Button full variant="ghost" onclick={onskip} data-skip>Skip</Button>
		{/if}
	{/snippet}
</FeedbackPanel>
