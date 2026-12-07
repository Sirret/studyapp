<!--
	A question's footer (DESIGN §7 StickyFooter, §10 "A question fits"): the Check (or Done) button
	and a quiet Skip while the exercise waits for its answer, then the feedback (AnswerFeedback). On
	a question taller than the screen it sticks to the bottom, so the buttons and feedback stay in view.
-->
<script lang="ts">
	import { checkMeta } from '#lib/exercises/exercise-ui.ts';
	import type { ExerciseResponse, StudyAnswer } from '#lib/services/study-types.ts';
	import StickyFooter from '#lib/ui/components/StickyFooter.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import AnswerFeedback from './AnswerFeedback.svelte';

	let {
		answer,
		response,
		busy,
		selfRated,
		canClaim,
		accepted,
		oncheck,
		oncontinue,
		onretry,
		onclaim,
		onskip
	}: {
		answer: StudyAnswer | null;
		response: ExerciseResponse | null;
		busy: boolean;
		/** Self-rated or a study screen: the button says "Done". */
		selfRated: boolean;
		/** A typed exercise: a wrong answer can be claimed with "I was right". */
		canClaim: boolean;
		accepted: string | null;
		oncheck: () => void;
		oncontinue: () => void;
		onretry: () => void;
		onclaim: () => void;
		onskip: () => void;
	} = $props();
</script>

<StickyFooter>
	{#if answer}
		<AnswerFeedback
			verdict={answer.verdict}
			{accepted}
			{canClaim}
			{oncontinue}
			{onretry}
			{onclaim}
			{onskip}
		/>
	{:else}
		<Button
			full
			size="session"
			disabled={!response}
			loading={busy}
			meta={checkMeta(response)}
			onclick={oncheck}
			data-check
		>
			{selfRated ? 'Done' : 'Check'}
		</Button>
		<Button full variant="ghost" disabled={busy} onclick={onskip} data-skip>Skip</Button>
	{/if}
</StickyFooter>
