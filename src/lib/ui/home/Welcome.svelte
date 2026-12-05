<!--
	Welcome (SESSION_NOTES §K, DESIGN §12 "Welcome"): shown whenever there are no courses. Yuki says
	hello beside the bubble (DESIGN §9), then "Try our courses" (primary, in view without scrolling
	at 390×844: UX_FIX_PASS B1; the sample and our course packs, nothing pre-ticked: Decisions log
	"Try our courses replaces Built-in courses"), "Bring my lectures" and "Make cards by hand", then
	the 3-step "how it works". Welcome is the walkthrough's first step (import or a course from the
	list), so no walkthrough card shows here. Never a payment-style push to add a course.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CourseId } from '#lib/db/schemas/common.ts';
	import { prefs } from '#lib/services/preferences.svelte.ts';
	import Hero from '../components/Hero.svelte';
	import YukiSays from '../components/YukiSays.svelte';
	import TryOurCourses from './TryOurCourses.svelte';
	import { effectOn } from '../delight/delight.ts';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';
	import Card from '../primitives/Card.svelte';

	let {
		onadded
	}: {
		/** After "Try our courses" saved the picked courses. */
		onadded: (courseIds: CourseId[]) => void;
	} = $props();

	/** DESIGN §9: big (about 100-180 px) on Welcome. */
	const YUKI_SIZE = 120;

	const STEPS = [
		{
			title: 'Bring your lectures',
			text: 'Your chatbot turns slides into notes and cards. You paste them here.'
		},
		{
			title: 'Learn a topic at a time',
			text: 'Short sections to read, then a couple of questions on each.'
		},
		{
			title: 'Keep it fresh',
			text: 'Cards come back just before you would forget them, planned around your exam.'
		}
	] as const;
</script>

<Hero
	title="Welcome."
	subline="A warm den for your lectures."
	snow={effectOn('snowFall', prefs.companion)}
/>
<YukiSays
	size={YUKI_SIZE}
	yuki={prefs.companion !== 'off'}
	text="Hi, I'm {prefs.companionName}. Try one of our courses, or bring your lectures."
/>
<Stack gap="sm">
	<TryOurCourses full {onadded} />
	<Button full variant="secondary" href={resolve('/import')}>Bring my lectures</Button>
	<Button full variant="ghost" href={resolve('/course/new')} data-make-by-hand
		>Make cards by hand</Button
	>
</Stack>
<Card label="How it works" tag="section">
	<ol class="steps">
		{#each STEPS as step, i (step.title)}
			<li>
				<span class="number" aria-hidden="true">{i + 1}</span>
				<span class="text"><strong>{step.title}.</strong> {step.text}</span>
			</li>
		{/each}
	</ol>
</Card>

<style>
	.steps {
		display: grid;
		gap: var(--gap-md);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: var(--touch-min) 1fr;
		align-items: start;
		gap: var(--gap-sm);
	}

	.number {
		display: grid;
		place-items: center;
		width: var(--touch-min);
		height: var(--touch-min);
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-pill);
		color: var(--text-strong);
		font-family: var(--font-wordmark);
		font-size: var(--type-heading-size);
	}

	.text {
		color: var(--text);
	}
</style>
