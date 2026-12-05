<!--
	The course map on the course page's side column (PROMPTS §3 @bigpicture, @habit, @links, @cheat;
	DESIGN §10 Course page, §12 "Cheat sheet"): how the topics connect and how they link (both
	collapsible: they run long), the questions to be able to answer, and a button that opens the
	cheat table in a Sheet (never inline). Tokens only.
-->
<script lang="ts">
	import type { CourseMap } from '#lib/db/schemas/course.ts';
	import SectionHeading from '../components/SectionHeading.svelte';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';

	interface Props {
		map: CourseMap;
		/** Anchor id of the section heading. */
		id?: string;
		/** Opens the cheat sheet; without it (or without a cheat table) there is no button. */
		oncheat?: () => void;
	}

	let { map, id, oncheat }: Props = $props();
	let connectsOpen = $state(false);
	let linksOpen = $state(false);
	const connectsId = $derived(`${id ?? 'course-map'}-connects`);
	const linksId = $derived(`${id ?? 'course-map'}-links`);
	/** `@links` name topics by key: show their titles (the key when a topic isn't in the map). */
	const links = $derived(
		map.links.map((link) => ({
			from: titleOf(link.from),
			to: titleOf(link.to),
			how: link.how
		}))
	);

	function titleOf(key: string): string {
		return map.topics.find((topic) => topic.key === key)?.title ?? key;
	}
</script>

<section class="course-map" aria-label="Course map">
	<Stack gap="lg">
		<SectionHeading title="Course map" {id} />

		{#if map.bigpicture.length > 0}
			<Stack gap="sm">
				<div class="subhead">
					<h3>How it connects</h3>
					<Button
						variant="ghost"
						aria-expanded={connectsOpen}
						aria-controls={connectsId}
						onclick={() => (connectsOpen = !connectsOpen)}
						>{connectsOpen ? 'Hide' : `Show ${map.bigpicture.length}`}</Button
					>
				</div>
				<ul id={connectsId} hidden={!connectsOpen}>
					{#each map.bigpicture as line (line)}
						<li>{line}</li>
					{/each}
				</ul>
			</Stack>
		{/if}

		{#if map.habit.length > 0}
			<Stack gap="sm">
				<h3>Questions to be able to answer</h3>
				<ul>
					{#each map.habit as question (question)}
						<li>{question}</li>
					{/each}
				</ul>
			</Stack>
		{/if}

		{#if links.length > 0}
			<Stack gap="sm">
				<div class="subhead">
					<h3>How the topics link</h3>
					<Button
						variant="ghost"
						aria-expanded={linksOpen}
						aria-controls={linksId}
						onclick={() => (linksOpen = !linksOpen)}
						>{linksOpen ? 'Hide' : `Show ${links.length}`}</Button
					>
				</div>
				<ul id={linksId} hidden={!linksOpen} data-map-links>
					{#each links as link, index (index)}
						<li><strong>{link.from} → {link.to}</strong>: {link.how}</li>
					{/each}
				</ul>
			</Stack>
		{/if}

		{#if map.cheat && oncheat}
			<Button variant="secondary" full onclick={oncheat} data-open-cheat-sheet
				>Open the cheat sheet</Button
			>
		{/if}
	</Stack>
</section>

<style>
	.subhead {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--gap-md);
	}

	h3 {
		margin: 0;
		color: var(--text-strong);
		font-family: var(--font-body);
		font-size: var(--type-body-size);
		font-weight: var(--type-strong-weight);
		line-height: var(--type-body-leading);
	}

	ul {
		margin: 0;
		padding-left: var(--space-20);
		display: grid;
		gap: var(--gap-xs);
		color: var(--text);
		font-family: var(--font-body);
		font-size: var(--type-body-size);
		line-height: var(--type-body-leading);
		overflow-wrap: anywhere;
	}

	ul[hidden] {
		display: none;
	}

	li::marker {
		color: var(--accent);
	}

	strong {
		color: var(--text-strong);
		font-weight: var(--type-strong-weight);
	}
</style>
