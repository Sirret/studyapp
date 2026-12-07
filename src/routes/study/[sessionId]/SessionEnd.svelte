<!--
	The study screen's end (DESIGN §7.3 session summary): practised, ready and skipped counts with
	the count-up and paw-walk delights as the companion level allows, the "what next" line, and the
	button back to where the session started.
-->
<script lang="ts">
	import { prefs } from '#lib/services/preferences.svelte.ts';
	import type { StudyView } from '#lib/services/study-types.ts';
	import SessionSummary from '#lib/ui/components/SessionSummary.svelte';
	import CountUp from '#lib/ui/delight/CountUp.svelte';
	import { effectOn } from '#lib/ui/delight/delight.ts';
	import PawWalk from '#lib/ui/delight/PawWalk.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	let {
		summary,
		next,
		companion,
		label,
		onleave
	}: {
		summary: NonNullable<StudyView['summary']>;
		next: string;
		companion: boolean;
		/** The button's text. */
		label: string;
		onleave: () => void;
	} = $props();
</script>

<SessionSummary
	practised={summary.practised}
	ready={summary.ready}
	skipped={summary.skipped}
	{next}
	{companion}
>
	{#snippet figure(value)}<CountUp {value} play={effectOn('countUp', prefs.companion)} />{/snippet}
	{#snippet actions()}<Button full onclick={onleave} data-session-continue>{label}</Button
		>{/snippet}
	{#snippet footer()}{#if effectOn('pawWalk', prefs.companion)}<PawWalk />{/if}{/snippet}
</SessionSummary>
