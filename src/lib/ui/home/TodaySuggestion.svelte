<!--
	Home's today (DESIGN §12 "Welcome, Home, Today", §9): Yuki beside the gentle suggestion ("Only
	if you fancy it…", Let's go / Not tonight), or resting when today's minutes are used, then the
	plan-fit note when the plan is short. `yuki={false}` shows the bubble alone (the companion is
	off, or the walkthrough card already has the screen's one Yuki).
-->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { CourseId } from '#lib/db/schemas/common.ts';
	import type { TodayPlanView } from '#lib/services/planner-types.ts';
	import StickyNote from '../components/StickyNote.svelte';
	import YukiSays from '../components/YukiSays.svelte';
	import { fitText } from '../plan/fit-text.ts';
	import Button from '../primitives/Button.svelte';
	import { suggestionOf } from './home-text.ts';

	let { plan, yuki }: { plan: TodayPlanView; yuki: boolean } = $props();

	/** DESIGN §9: big (about 100-180 px) on Home; 96 keeps the bubble readable at 360 px. */
	const YUKI_SIZE = 96;

	let starting = $state(false);
	let notTonight = $state(false);

	const suggestion = $derived(suggestionOf(plan));

	/** "Let's go": today's review of the suggested course, back to Home when it ends. */
	async function startSuggested(): Promise<void> {
		if (!suggestion) return;
		starting = true;
		try {
			const id = suggestion.course.id as CourseId;
			const wiring = await import('#lib/services/study-wiring.ts');
			const view = await wiring.coursePlanService.startReview(id);
			const study = resolve('/study/[sessionId]', { sessionId: view.sessionId });
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolve()d path plus a query
			await goto(`${study}?back=${encodeURIComponent(resolve('/'))}`);
		} finally {
			starting = false;
		}
	}
</script>

{#if plan.done}
	<YukiSays
		state="sleepy"
		size={YUKI_SIZE}
		{yuki}
		text="That's what today can hold. Rest now — you can keep going if you want."
	/>
{:else if suggestion && !notTonight}
	<YukiSays size={YUKI_SIZE} {yuki} text={suggestion.text}>
		<p class="note">No clock, and it's fine to stop whenever.</p>
		<div class="actions">
			<Button loading={starting} onclick={startSuggested} data-suggestion>Let's go</Button>
			<Button variant="ghost" onclick={() => (notTonight = true)}>Not tonight</Button>
		</div>
	</YukiSays>
{/if}
{#if plan.shortfall}
	{@const fit = fitText(plan.shortfall)}
	<StickyNote title={fit.title}>
		<span data-plan-fit>{fit.body}</span>
		{#snippet actions()}
			<Button variant="secondary" href={resolve('/planner')}>See the plan</Button>
		{/snippet}
	</StickyNote>
{/if}

<style>
	.note {
		margin: 0;
		color: var(--text-soft);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--gap-sm);
	}
</style>
