<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { CourseId, SessionId, TopicId } from '#lib/db/schemas/common.ts';
	import Exercise from '#lib/exercises/Exercise.svelte';
	import { hintLabel } from '#lib/exercises/exercise-ui.ts';
	import { logger } from '#lib/services/app.ts';
	import { prefs } from '#lib/services/preferences.svelte.ts';
	import type {
		ExerciseResponse,
		MicroHint,
		StudyAnswer,
		StudyView,
		SessionPhase
	} from '#lib/services/study-types.ts';
	import EmptyState from '#lib/ui/components/EmptyState.svelte';
	import ExerciseCard from '#lib/ui/components/ExerciseCard.svelte';
	import HintLink from '#lib/ui/components/HintLink.svelte';
	import PhaseInterstitial from '#lib/ui/components/PhaseInterstitial.svelte';
	import RoundSummary from '#lib/ui/components/RoundSummary.svelte';
	import SessionSummary from '#lib/ui/components/SessionSummary.svelte';
	import StickyNote from '#lib/ui/components/StickyNote.svelte';
	import Toast from '#lib/ui/components/Toast.svelte';
	import CountUp from '#lib/ui/delight/CountUp.svelte';
	import { effectOn } from '#lib/ui/delight/delight.ts';
	import PawLoader from '#lib/ui/delight/PawLoader.svelte';
	import PawWalk from '#lib/ui/delight/PawWalk.svelte';
	import SnowBurst from '#lib/ui/delight/SnowBurst.svelte';
	import SnowFlurry from '#lib/ui/delight/SnowFlurry.svelte';
	import Screen from '#lib/ui/layout/Screen.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import QuestionFooter from './QuestionFooter.svelte';
	import SessionTop from './SessionTop.svelte';
	import { SessionDelight } from './session-delight.svelte.ts';
	import { claimable, claimLine, isTypingTarget } from './feedback-text.ts';
	import { learnHref, nextLineFor } from './session-text.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Where the summary's button goes: the screen that started the session, else Today. */
	async function leave(): Promise<void> {
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- `back` is an in-app path built with resolve() by the screen that started the session
		await goto(data.back ?? resolve('/'));
	}

	type Service = (typeof import('#lib/services/study-wiring.ts'))['studyService'];
	let service: Service | undefined;
	let view = $state<StudyView | null>(null);
	const nextLine = $derived(nextLineFor(view?.mode));

	let failed = $state(false);
	let answer = $state<StudyAnswer | null>(null);
	let response: ExerciseResponse | null = $state(null);
	let hint: MicroHint | null = $state(null);
	let busy = $state(false);
	let accepted: string | null = $state(null);
	let interstitial: SessionPhase | null = $state(null);
	const delight = new SessionDelight();
	let presented = $state(0);
	/** After "I was right" counted: the session to continue with. */
	let claimed: StudyView | null = $state(null);
	/** The "Skipped" toast; the key restarts its timer on each skip. */
	let skippedToast = $state(0);

	const companion = $derived(prefs.companion !== 'off');
	const shown = $derived(view?.item ?? null);
	/** A Learn screen's questions keep the Learn header (UX_FIX_PASS B7). */
	let learnTitle = $state('Learn');
	const learn = $derived(
		view && data.learn ? { title: learnTitle, href: learnHref(view.course.id, data.learn) } : null
	);

	async function load(): Promise<void> {
		try {
			const wiring = await import('#lib/services/study-wiring.ts');
			service = wiring.studyService;
			const opened = await service.open(data.sessionId as SessionId);
			if (opened) show(opened);
			else failed = true;
			const topic = data.learn?.topic as TopicId | undefined;
			const name =
				opened &&
				topic &&
				(await wiring.learnService.topicName(opened.course.id as CourseId, topic));
			if (name) learnTitle = `Learn · ${name}`;
		} catch (error) {
			logger.error('study', 'open failed', { error: String(error) });
			failed = true;
		}
	}

	$effect(() => {
		void load();
	});

	/** Puts a view on screen; between phases on full, a short interstitial first (DESIGN §7.3). */
	function show(next: StudyView): void {
		const changed = view !== null && next.phase !== view.phase && next.item !== null;
		if (changed && prefs.companion === 'full' && !next.round) interstitial = next.phase;
		view = next;
		answer = null;
		response = null;
		hint = null;
		accepted = null;
		claimed = null;
		presented += 1;
		if (__DEV_ROUTES__) {
			// e2e hook: the spec on screen and a counter that moves with every new view.
			const hook = window as unknown as Record<string, unknown>;
			hook.__snowpackExercise = next.item?.exercise ?? null;
			hook.__snowpackStep = presented;
		}
	}

	async function submit(): Promise<void> {
		const item = view?.item;
		if (!service || !view || !item || !response || busy) return;
		busy = true;
		try {
			const result = await service.submit(view.sessionId, response);
			const graded = item.exercise.shape !== 'selfRate' && item.exercise.shape !== 'study';
			if (!graded) show(result.view);
			else {
				if (item.firstAttempt) delight.react(result.verdict.correct, result.becameReady);
				answer = result;
			}
		} finally {
			busy = false;
		}
	}

	/** The micro hint for the exercise on screen; the answer is then logged `hinted`. */
	function askHint(): void {
		if (service && view && !answer) hint = service.hint(view.sessionId);
	}

	/** "I was right" on the typed answer just checked wrong (every typed format). */
	async function iWasRight(): Promise<void> {
		if (!service || !view || !answer || !shown) return;
		const typed = response?.shape === 'type' ? response.typed : '';
		const { counted, view: after } = await service.iWasRight(view.sessionId, {
			typed,
			reviewEventId: answer.reviewEventId
		});
		accepted = claimLine(shown.exercise.shape, typed, counted);
		if (counted) claimed = after;
	}

	/** Continue: on after a right answer or a claim; after a wrong one the card moves on. */
	function next(): void {
		if (!answer || !view) return;
		if (claimed) show(claimed);
		else if (answer.verdict.correct) show(answer.view);
		else void act(() => (service as Service).moveOn(view!.sessionId));
	}

	/** Skip the card on screen; the toast offers Undo. */
	async function skip(): Promise<void> {
		if (!service || !view?.item || busy || answer?.verdict.correct || claimed) return;
		await act(() => (service as Service).skip(view!.sessionId));
		skippedToast += 1;
	}

	function undoSkip(): void {
		skippedToast = 0;
		if (view) void act(() => (service as Service).undoSkip(view!.sessionId));
	}

	/** S skips on a laptop, unless a field has focus (typing an "s" never skips). */
	function onkey(event: KeyboardEvent): void {
		if (event.key !== 's' && event.key !== 'S') return;
		if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
		event.preventDefault();
		void skip();
	}

	/**
	 * Inside a Learn unit there is no ceremony (SESSION_NOTES B): a round that ends carries straight
	 * on, and the end of the step goes straight back to the unit. A Learn topic step (`unit=learn`)
	 * also goes straight back, but its count rounds still pause (Q16).
	 */
	let leaving = false;
	$effect(() => {
		if (!data.inUnit || !view || !service) return;
		const current = view;
		// `untrack`: `act` reads and writes `busy`, which must not re-run this effect.
		untrack(() => {
			if (current.ended && !leaving) {
				leaving = true;
				void leave();
			} else if (current.round && !current.ended && !data.roundPause) {
				void act(() =>
					(service as Service).continueRound(current.sessionId, { afterBreak: false })
				);
			}
		});
	});

	async function act(change: () => Promise<StudyView>): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			show(await change());
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Study</title></svelte:head>
<svelte:window onkeydown={onkey} />

{#if failed}
	<Screen>
		<StickyNote title="This session can't be opened">
			It may have been finished on another tab, or the link is wrong. Your progress is saved.
			{#snippet actions()}<Button onclick={() => goto(resolve('/'))}>Back to Today</Button
				>{/snippet}
		</StickyNote>
	</Screen>
{:else if !view}
	<Screen>
		<EmptyState message="Opening your session…" companion={false}>
			{#snippet action()}<PawLoader />{/snippet}
		</EmptyState>
	</Screen>
{:else}
	<Screen>
		{#snippet top()}
			{#if view && !view.ended}
				<!-- One Yuki per screen: a round summary or interstitial shows its own (DESIGN §9). -->
				<SessionTop
					{view}
					yuki={delight.yuki}
					{learn}
					companion={companion && !view.round && !interstitial}
				/>
			{/if}
		{/snippet}
		{#if skippedToast > 0 && !view.ended}
			{#key skippedToast}
				<Toast
					message="Skipped. It comes back next session."
					action="Undo"
					onaction={undoSkip}
					ondismiss={() => (skippedToast = 0)}
				/>
			{/key}
		{/if}
		{#if data.inUnit && (view.ended || (view.round && !data.roundPause))}
			<EmptyState message="Back to the part…" companion={false}>
				{#snippet action()}<PawLoader />{/snippet}
			</EmptyState>
		{:else if view.ended && view.summary}
			<SessionSummary
				practised={view.summary.practised}
				ready={view.summary.ready}
				skipped={view.summary.skipped}
				next={nextLine}
				{companion}
			>
				{#snippet figure(value)}<CountUp
						{value}
						play={effectOn('countUp', prefs.companion)}
					/>{/snippet}
				{#snippet actions()}<Button full onclick={leave} data-session-continue
						>{data.back ? 'Continue' : 'Back to Today'}</Button
					>{/snippet}
				{#snippet footer()}{#if effectOn('pawWalk', prefs.companion)}<PawWalk />{/if}{/snippet}
			</SessionSummary>
		{:else if view.round}
			<RoundSummary
				summary={view.round}
				{companion}
				oncontinue={(options) =>
					act(() => (service as Service).continueRound(view!.sessionId, options))}
				onstop={() => act(() => (service as Service).stop(view!.sessionId))}
			/>
		{:else if interstitial}
			<PhaseInterstitial phase={interstitial} ondone={() => (interstitial = null)} />
		{:else if shown}
			{#key presented}
				<ExerciseCard
					instruction={shown.exercise.instruction}
					prompt={shown.exercise.prompt}
					context={shown.exercise.shape === 'type' ? shown.exercise.context : []}
					dots={shown.exercise.shape === 'selfRate' || shown.exercise.shape === 'study'
						? undefined
						: shown.dots}
				>
					{#snippet body()}
						<Exercise
							spec={shown.exercise}
							verdict={answer?.verdict ?? null}
							challenge={view?.mode === 'practice'}
							{hint}
							media={(id) => (service as Service).media(id)}
							bind:response
							onsubmit={submit}
						/>
						{@const hintText = hintLabel(shown.exercise.shape)}
						{#if hintText && !answer}
							<HintLink label={hintText} {hint} onrequest={askHint} />
						{/if}
						<SnowBurst key={delight.burst} />
						<SnowFlurry key={delight.flurry} />
					{/snippet}
				</ExerciseCard>
				<QuestionFooter
					{answer}
					{response}
					{busy}
					{accepted}
					selfRated={shown.exercise.shape === 'selfRate' || shown.exercise.shape === 'study'}
					canClaim={claimable(shown.exercise)}
					oncheck={submit}
					oncontinue={next}
					onretry={() => answer && show(answer.view)}
					onclaim={iWasRight}
					onskip={skip}
				/>
			{/key}
		{/if}
	</Screen>
{/if}
