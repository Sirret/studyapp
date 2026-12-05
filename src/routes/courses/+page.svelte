<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CourseId } from '#lib/db/schemas/common.ts';
	import { logger } from '#lib/services/app.ts';
	import type { ShelfFolders } from '#lib/services/folder-service.ts';
	import EmptyState from '#lib/ui/components/EmptyState.svelte';
	import StickyNote from '#lib/ui/components/StickyNote.svelte';
	import PawLoader from '#lib/ui/delight/PawLoader.svelte';
	import TryOurCourses from '#lib/ui/home/TryOurCourses.svelte';
	import BottomNav from '#lib/ui/layout/BottomNav.svelte';
	import { bottomNavHrefs } from '#lib/ui/layout/nav-hrefs.ts';
	import Row from '#lib/ui/layout/Row.svelte';
	import Screen from '#lib/ui/layout/Screen.svelte';
	import SettingsLink from '#lib/ui/layout/SettingsLink.svelte';
	import Sidebar from '#lib/ui/layout/Sidebar.svelte';
	import TopBar from '#lib/ui/layout/TopBar.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import ShelfBoard from '#lib/ui/shelf/ShelfBoard.svelte';
	import { shelfBooks, type ShelfBookView } from '#lib/ui/shelf/shelf-view.ts';

	/**
	 * The Shelf (UX_FIX_PASS B4, Part C; DESIGN §12 "Courses"): the header actions (Try our
	 * courses, Import notes, Plan, Availability), then search, sort, folders and the book grid in
	 * `ShelfBoard`. Delete stays on the course page.
	 */
	const navHrefs = bottomNavHrefs();

	let books = $state<ShelfBookView[] | null>(null);
	let shelf = $state<ShelfFolders>({ folders: [], unfiled: [], order: [] });
	let lastSession = $state<ReadonlyMap<CourseId, number>>(new Map());
	let failed = $state(false);

	async function refresh(): Promise<void> {
		try {
			const services = await import('#lib/services/study-wiring.ts');
			await services.ensureCardPaths();
			const [plan, reading, folders, last] = await Promise.all([
				services.plannerService.today(),
				services.homeService.shelf(),
				services.folderService.read(),
				services.lastSessionByCourse()
			]);
			shelf = folders;
			lastSession = last;
			books = shelfBooks(plan.courses, reading);
		} catch (error: unknown) {
			logger.error('shelf', 'courses not loaded', { error: String(error) });
			failed = true;
		}
	}

	$effect(() => {
		void refresh();
	});
</script>

<Screen nav container>
	{#snippet side()}<Sidebar active="shelf" hrefs={navHrefs} />{/snippet}
	{#snippet top()}
		<TopBar title="Shelf">
			{#snippet trailing()}<SettingsLink />{/snippet}
		</TopBar>
	{/snippet}
	<div class="head">
		<h2>Your shelf</h2>
		<Row gap="sm">
			<TryOurCourses variant="secondary" onadded={() => void refresh()} />
			<Button variant="secondary" paw={false} href={resolve('/import')}>Import notes</Button>
			<Button variant="ghost" href={resolve('/planner')}>Plan</Button>
			<Button variant="ghost" href={`${resolve('/planner')}#availability`}>Availability</Button>
		</Row>
	</div>
	{#if failed}
		<StickyNote title="Your courses didn't load">
			Reload the page to try again. Nothing was lost.
			{#snippet actions()}<Button onclick={() => location.reload()}>Reload</Button>{/snippet}
		</StickyNote>
	{:else if books === null}
		<EmptyState message="Loading your courses…" companion={false}>
			{#snippet action()}<PawLoader />{/snippet}
		</EmptyState>
	{:else if books.length === 0}
		<EmptyState message="No courses on the shelf yet.">
			{#snippet action()}<Button href={resolve('/')}>See the ways to start</Button>{/snippet}
		</EmptyState>
	{:else}
		<ShelfBoard {books} {shelf} {lastSession} onchange={refresh} />
	{/if}
	<BottomNav active="shelf" hrefs={navHrefs} />
</Screen>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--gap-sm) var(--gap-md);
	}

	h2 {
		margin: 0;
		font-family: var(--font-body);
		font-size: var(--type-title-size);
		font-weight: var(--type-heading-weight);
		line-height: var(--leading-ui);
	}
</style>
