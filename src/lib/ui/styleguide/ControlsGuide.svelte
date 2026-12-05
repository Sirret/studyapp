<!--
	Style-guide section for the UX pass's Shelf, import, walkthrough, question and editor pieces
	(DESIGN §7): BookCard with its Menu, SearchField, Stepper, WalkthroughCard, StickyFooter and
	ZoomFrame. The examples work (menus open, steps go back) but nothing is stored. Dev builds only.
-->
<script lang="ts">
	import BookCard from '../components/BookCard.svelte';
	import Menu from '../components/Menu.svelte';
	import type { MenuItem } from '../components/menu-position.ts';
	import SearchField from '../components/SearchField.svelte';
	import StickyFooter from '../components/StickyFooter.svelte';
	import Stepper from '../components/Stepper.svelte';
	import WalkthroughCard from '../components/WalkthroughCard.svelte';
	import ZoomFrame from '../components/ZoomFrame.svelte';
	import PageGrid from '../layout/PageGrid.svelte';
	import Button from '../primitives/Button.svelte';
	import GuideRow from './GuideRow.svelte';
	import GuideSection from './GuideSection.svelte';
	import { GUIDE_PICTURE_URL } from './guide-data-figures.ts';

	const BOOKS = [
		{ title: 'Networking', color: 'night', exam: 'Exam in 12 days', done: '4 of 9 topics learned' },
		{ title: 'Databases', color: 'brass', exam: 'No exam date yet', done: '1 of 6 topics learned' },
		{
			title: 'Operating systems and concurrency',
			color: 'oxblood',
			exam: 'Exam in 3 days',
			done: 'Everything learned'
		}
	] as const;
	const IMPORT_STEPS = ['Course', 'Prompt', 'Paste', 'Check', 'Done'] as const;
	const WALKTHROUGH = [
		'Bring in your notes, or try one of our courses first.',
		'Pick what to study: a course, a topic or one section.',
		'Set an exam date and I will plan the days before it.',
		'Start your first session. Short ones count.'
	] as const;

	let chosen = $state('nothing yet');
	let query = $state('');
	let importStep = $state(3);
	let walkStep = $state(1);
	let walkDone = $state(false);

	const menu = (title: string): MenuItem[] =>
		['Colour', 'Add to folder', 'Move up', 'Move down', 'Move to top'].map((action) => ({
			id: action,
			label: action,
			onselect: () => (chosen = `${action} · ${title}`)
		}));
</script>

<GuideSection id="controls" title="Shelf, import and question pieces" layer="Layer 8">
	<GuideRow label="BookCard: cover strip, title heading, exam line, progress, one action, … menu">
		<div class="full">
			<PageGrid layout="cards">
				{#each BOOKS as book (book.title)}
					<BookCard
						title={book.title}
						color={book.color}
						href="#controls"
						exam={book.exam}
						menu={menu(book.title)}
					>
						{#snippet progress()}{book.done}{/snippet}
						{#snippet action()}<Button variant="secondary" paw={false}>Review</Button>{/snippet}
					</BookCard>
				{/each}
			</PageGrid>
		</div>
		<p class="note" data-menu-choice>Menu choice: {chosen}</p>
	</GuideRow>
	<GuideRow label="Menu on its own (Esc or a tap outside closes; one item disabled)">
		<Menu
			label="More for the sample"
			items={[
				{ id: 'a', label: 'Rename', onselect: () => (chosen = 'Rename') },
				{ id: 'b', label: 'Move to top', onselect: () => {}, disabled: true }
			]}
		/>
	</GuideRow>
	<GuideRow label="SearchField: icon, live value, clear button when there is text">
		<div class="full">
			<SearchField label="Search courses" placeholder="Search courses" bind:value={query} />
			<p class="note">Filtering by: {query === '' ? 'everything' : `“${query}”`}</p>
		</div>
	</GuideRow>
	<GuideRow label="Stepper: earlier steps go back; the current one is bold">
		<div class="full">
			<Stepper
				steps={IMPORT_STEPS}
				current={importStep}
				label="Import steps"
				onback={(index) => (importStep = index)}
			/>
			<Button variant="ghost" onclick={() => (importStep = Math.min(importStep + 1, 4))}
				>Next step</Button
			>
		</div>
	</GuideRow>
	<GuideRow label="WalkthroughCard: one step at a time, never modal">
		<div class="full">
			{#if walkDone}
				<Button variant="ghost" onclick={() => ((walkStep = 1), (walkDone = false))}
					>Replay the walkthrough</Button
				>
			{:else}
				<WalkthroughCard
					step={walkStep}
					total={WALKTHROUGH.length}
					text={WALKTHROUGH[walkStep - 1] ?? ''}
					onnext={() => (walkStep < WALKTHROUGH.length ? walkStep++ : (walkDone = true))}
					onskip={() => (walkDone = true)}
				/>
			{/if}
		</div>
	</GuideRow>
	<GuideRow label="StickyFooter: in this short box it sticks to the bottom until you scroll to it">
		<div class="full scroller">
			<p>Which layer of the OSI model decides the route a packet takes between networks?</p>
			{#each ['Physical', 'Data link', 'Network', 'Transport', 'Session'] as option (option)}
				<p class="option">{option}</p>
			{/each}
			<StickyFooter>
				<p class="note">Network: routers read the IP address.</p>
				<Button full paw={false}>Next question</Button>
			</StickyFooter>
		</div>
	</GuideRow>
	<GuideRow label="ZoomFrame: zoom buttons and pinch, the frame scrolls">
		<div class="full">
			<ZoomFrame label="Sample network picture">
				<img src={GUIDE_PICTURE_URL} alt="A router above a switch between two hosts" />
			</ZoomFrame>
		</div>
	</GuideRow>
</GuideSection>

<style>
	.full {
		display: grid;
		gap: var(--gap-sm);
		width: 100%;
	}

	.note {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}

	.scroller {
		max-height: var(--size-px-260);
		overflow: auto;
		padding: 0 var(--gap-md);
		border: var(--hairline) dashed var(--decor);
	}

	.option {
		margin: 0;
		padding: var(--gap-md) 0;
		border-bottom: var(--hairline) solid var(--line);
	}

	img {
		display: block;
		width: 100%;
		height: auto;
	}
</style>
