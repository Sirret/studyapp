<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { APP_SHORT_NAME } from '#lib/config/defaults.ts';
	import { logger } from '#lib/services/app.ts';
	import type { LeftOffView, ShelfCourseView } from '#lib/services/home-service.ts';
	import type { TodayPlanView } from '#lib/services/planner-types.ts';
	import { prefs } from '#lib/services/preferences.svelte.ts';
	import EmptyState from '#lib/ui/components/EmptyState.svelte';
	import Hero from '#lib/ui/components/Hero.svelte';
	import Stamp from '#lib/ui/components/Stamp.svelte';
	import StickyNote from '#lib/ui/components/StickyNote.svelte';
	import PawLoader from '#lib/ui/delight/PawLoader.svelte';
	import { effectOn } from '#lib/ui/delight/delight.ts';
	import { dateStamp } from '#lib/ui/home/home-text.ts';
	import LeftOffCard from '#lib/ui/home/LeftOffCard.svelte';
	import ShelfPreview from '#lib/ui/home/ShelfPreview.svelte';
	import TodaySuggestion from '#lib/ui/home/TodaySuggestion.svelte';
	import Walkthrough from '#lib/ui/home/Walkthrough.svelte';
	import Welcome from '#lib/ui/home/Welcome.svelte';
	import BottomNav from '#lib/ui/layout/BottomNav.svelte';
	import { bottomNavHrefs } from '#lib/ui/layout/nav-hrefs.ts';
	import PageGrid from '#lib/ui/layout/PageGrid.svelte';
	import Screen from '#lib/ui/layout/Screen.svelte';
	import SettingsLink from '#lib/ui/layout/SettingsLink.svelte';
	import Sidebar from '#lib/ui/layout/Sidebar.svelte';
	import TopBar from '#lib/ui/layout/TopBar.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';

	/**
	 * Home (SESSION_NOTES §K, DESIGN §10, §12 "Welcome, Home, Today"): Welcome when there are no
	 * courses; otherwise the den in two columns from 1024 px: the walkthrough, where you left off and
	 * today's suggestion on the left, the shelf preview on the right. One Yuki (DESIGN §9). No streaks.
	 */
	const navHrefs = bottomNavHrefs();
	const today = dateStamp(new Date());

	let plan = $state<TodayPlanView | null>(null);
	let leftOff = $state<LeftOffView | null>(null);
	let shelf = $state<ShelfCourseView[]>([]);
	let failed = $state(false);
	let adding = $state(false);
	/** The walkthrough card is showing: it has the screen's one Yuki. */
	let guiding = $state(false);

	async function wiring() {
		return import('#lib/services/study-wiring.ts');
	}

	async function refresh(): Promise<void> {
		try {
			const services = await wiring();
			await services.ensureCardPaths();
			const [today, last, courses] = await Promise.all([
				services.plannerService.today(),
				services.homeService.leftOff(),
				services.homeService.shelf()
			]);
			leftOff = last;
			shelf = courses;
			plan = today;
		} catch (error: unknown) {
			logger.error('today', 'plan not loaded', { error: String(error) });
			failed = true;
		}
	}

	$effect(() => {
		void refresh();
	});

	/** Welcome's "Try a sample course": adds it, then opens it. */
	async function trySample(): Promise<void> {
		adding = true;
		try {
			const courseId = await (await import('#lib/services/import-wiring.ts')).addSampleCourse();
			if (courseId === null) await refresh();
			else await goto(resolve('/course/[courseId]', { courseId }));
		} finally {
			adding = false;
		}
	}

	const den = $derived(plan !== null && plan.courses.length > 0);

	function leftOffHref(view: LeftOffView): string {
		const courseId = view.courseId;
		switch (view.mode) {
			case 'learn':
				return `${resolve('/course/[courseId]/learn', { courseId })}?topic=${view.topicId}`;
			case 'practice':
				return resolve('/course/[courseId]/practice', { courseId });
			case 'exam':
				return resolve('/course/[courseId]/exam', { courseId });
		}
	}
</script>

<Screen nav container={den}>
	{#snippet side()}<Sidebar active="den" hrefs={navHrefs} yuki={false} />{/snippet}
	{#snippet top()}
		<TopBar title={APP_SHORT_NAME} wordmark>
			{#snippet leading()}<span class="date"><Stamp text={today} /></span>{/snippet}
			{#snippet trailing()}<SettingsLink />{/snippet}
		</TopBar>
	{/snippet}
	{#if failed}
		<StickyNote title="Today's plan didn't load">
			Reload the page to try again. Nothing was lost.
			{#snippet actions()}<Button onclick={() => location.reload()}>Reload</Button>{/snippet}
		</StickyNote>
	{:else if plan === null}
		<EmptyState message="Loading today's plan…" companion={false}>
			{#snippet action()}<PawLoader />{/snippet}
		</EmptyState>
	{:else if plan.courses.length === 0}
		<Welcome {adding} onsample={trySample} onadded={() => void refresh()} />
	{:else}
		<Hero
			title="Welcome back."
			subline="Snow's still falling. Your place is kept."
			snow={effectOn('snowFall', prefs.companion)}
		/>
		<PageGrid layout="even">
			{#snippet main()}
				<Walkthrough place="home" bind:shown={guiding} />
				{#if leftOff}<LeftOffCard view={leftOff} href={leftOffHref(leftOff)} />{/if}
				{#if plan}<TodaySuggestion {plan} yuki={prefs.companion !== 'off' && !guiding} />{/if}
			{/snippet}
			{#snippet side()}<ShelfPreview courses={shelf} />{/snippet}
		</PageGrid>
	{/if}
	<BottomNav active="den" hrefs={navHrefs} />
</Screen>

<style>
	.date {
		white-space: nowrap;
	}
</style>
