<!--
	Style-guide section for the page pieces of the UX pass (DESIGN §5–§7, §9, §10): container and
	page grids, cards with their one eyebrow, list rows, phase labels and YukiSays. Dev builds only.
-->
<script lang="ts">
	import Eyebrow from '../components/Eyebrow.svelte';
	import ListRow from '../components/ListRow.svelte';
	import PhaseLabel from '../components/PhaseLabel.svelte';
	import StatusBadge from '../components/StatusBadge.svelte';
	import YukiSays from '../components/YukiSays.svelte';
	import Container from '../layout/Container.svelte';
	import PageGrid from '../layout/PageGrid.svelte';
	import Button from '../primitives/Button.svelte';
	import Card from '../primitives/Card.svelte';
	import GuideRow from './GuideRow.svelte';
	import GuideSection from './GuideSection.svelte';

	const PHASES = ['warmup', 'new', 'recall', 'discrimination', 'cleanup'] as const;
	const BOOKS = ['Networking', 'Databases', 'Security'] as const;
</script>

<GuideSection id="page" title="Page layout and cards" layer="Layer 8">
	<GuideRow label="Card: eyebrow, heading, body; with a book stripe; raised (printed shadow)">
		<div class="full">
			<Card>
				<Eyebrow>Where you left off</Eyebrow>
				<h3>Databases · Normalisation</h3>
				<p>Section 2 of 6 · <StatusBadge status="learning" /></p>
			</Card>
		</div>
		<div class="full"><Card stripe="teal">A card with a teal book stripe.</Card></div>
		<div class="full"><Card raised>A raised card keeps the printed paper shadow.</Card></div>
	</GuideRow>
	<GuideRow label="List rows: 44 px, 12 px padding, a line between rows">
		<div class="full">
			<Card>
				<ul class="list">
					<ListRow href="#page">
						OSI model
						{#snippet trailing()}3 sections{/snippet}
					</ListRow>
					<ListRow href="#page">
						TCP and UDP
						{#snippet trailing()}<StatusBadge status="exam-ready" />{/snippet}
					</ListRow>
					<ListRow>Routing (no link)</ListRow>
				</ul>
			</Card>
		</div>
	</GuideRow>
	<GuideRow label="Phase labels (sentence case; the new phase reads First time)">
		{#each PHASES as phase (phase)}<PhaseLabel {phase} />{/each}
	</GuideRow>
	<GuideRow label="YukiSays: Yuki left, bubble right; small; companion off">
		<div class="full">
			<YukiSays text="Morning! Databases first, about 25 minutes.">
				<div><Button variant="ghost">Not tonight</Button></div>
			</YukiSays>
		</div>
		<div class="full"><YukiSays text="Nice, that one stuck." state="happy" size={56} still /></div>
		<div class="full"><YukiSays text="Nothing due today. Rest well." yuki={false} /></div>
	</GuideRow>
	<GuideRow label="Container with a split grid (3 : 2 from 1024 px)">
		<div class="full frame">
			<Container>
				<PageGrid layout="split">
					{#snippet main()}<Card>Doors and topics</Card><Card>More main</Card>{/snippet}
					{#snippet side()}<Card>Map and links</Card>{/snippet}
				</PageGrid>
			</Container>
		</div>
	</GuideRow>
	<GuideRow label="Even grid (two equal columns from 1024 px)">
		<div class="full">
			<PageGrid layout="even">
				{#snippet main()}<Card>Left off and today</Card>{/snippet}
				{#snippet side()}<Card>Shelf preview</Card>{/snippet}
			</PageGrid>
		</div>
	</GuideRow>
	<GuideRow label="Card grid (Shelf: min 300 px per card)">
		<div class="full">
			<PageGrid layout="cards">
				{#each BOOKS as book (book)}<Card>{book}</Card>{/each}
			</PageGrid>
		</div>
	</GuideRow>
</GuideSection>

<style>
	.full {
		width: 100%;
	}

	.frame {
		outline: var(--hairline) dashed var(--decor);
	}

	h3 {
		margin: var(--gap-xs) 0;
		font-size: var(--type-heading-size);
		font-weight: var(--type-heading-weight);
	}

	p {
		margin: 0;
	}

	.list {
		margin: 0;
		padding: 0;
	}
</style>
