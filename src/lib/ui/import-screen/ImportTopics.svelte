<!--
	The topics of a checked import (UX_FIX_PASS B6, Part D): for each, where it goes and whether the
	student has read it. A topic that overlaps existing ones asks: "Update <topic>" for each match
	or "Keep as a new topic" (one match preselected, several → nothing preselected, and the page
	keeps "Add to course" off until a pick). Read / haven't read defaults to haven't read, with
	"all" shortcuts. Decisions log "UX pass Q7", "UX pass 2e-4 import steps", import preview.
-->
<script lang="ts">
	import type { Placement } from '#lib/db/schemas/common.ts';
	import type { TopicChoice, TopicPreview } from '#lib/services/import-service.ts';
	import { countOf } from '#lib/util/plural.ts';
	import SectionHeading from '../components/SectionHeading.svelte';
	import Row from '../layout/Row.svelte';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';
	import Card from '../primitives/Card.svelte';
	import RadioList from '../primitives/RadioList.svelte';
	import Segmented from '../primitives/Segmented.svelte';
	import { choiceFor, choiceFrom, choiceOptions, choiceValue } from './import-steps.ts';

	let {
		topics,
		placements,
		choices,
		onPlacement,
		onChoice
	}: {
		topics: readonly TopicPreview[];
		placements: ReadonlyMap<string, Placement>;
		choices: ReadonlyMap<string, TopicChoice>;
		onPlacement: (topicName: string, placement: Placement) => void;
		onChoice: (topicName: string, choice: TopicChoice) => void;
	} = $props();

	const PLACEMENTS = [
		{ value: 'unread', label: "Haven't read" },
		{ value: 'read', label: 'Read it' }
	] as const;

	/** The existing topic it would update, if the current choice is an update. */
	function target(topic: TopicPreview): TopicPreview['matches'][number] | undefined {
		const choice = choiceFor(topic, choices);
		if (choice?.kind !== 'update') return undefined;
		return topic.matches.find((match) => match.id === choice.topicId);
	}

	function placementOf(topic: TopicPreview): Placement {
		return placements.get(topic.name) ?? target(topic)?.placement ?? 'unread';
	}

	function line(topic: TopicPreview): string {
		const cards = countOf(topic.cards, 'card');
		const goesTo = target(topic);
		if (goesTo) return `Adds to ${goesTo.name} · ${cards}`;
		if (topic.matches.length > 1 && !choiceFor(topic, choices))
			return `Matches ${countOf(topic.matches.length, 'topic')} · ${cards}`;
		return `New topic · ${cards}`;
	}

	function setAll(placement: Placement): void {
		for (const topic of topics) onPlacement(topic.name, placement);
	}
</script>

<Stack gap="sm">
	<SectionHeading title="Where they go and what you've read" />
	<p class="muted">
		Haven't read: Yuki teaches it step by step first. Read it: straight to quizzes.
	</p>
	<Row gap="sm">
		<Button variant="secondary" onclick={() => setAll('read')}>I've read all of these</Button>
		<Button variant="ghost" onclick={() => setAll('unread')}>Mark all unread</Button>
	</Row>
	{#each topics as topic (topic.name)}
		<Card>
			<Stack gap="sm">
				<Stack gap="xs">
					<strong>{topic.name}</strong>
					<span class="muted" data-topic-line>{line(topic)}</span>
				</Stack>
				{#if topic.matches.length > 0}
					<RadioList
						legend={topic.matches.length > 1
							? `“${topic.name}” overlaps these topics. Where should it go?`
							: `“${topic.name}” overlaps a topic you have. Where should it go?`}
						options={choiceOptions(topic)}
						value={choiceValue(choiceFor(topic, choices))}
						onchange={(value) => onChoice(topic.name, choiceFrom(value))}
					/>
				{/if}
				<Segmented
					label="Placement for {topic.name}"
					options={PLACEMENTS}
					value={placementOf(topic)}
					onchange={(placement) => onPlacement(topic.name, placement)}
				/>
			</Stack>
		</Card>
	{/each}
</Stack>

<style>
	p {
		margin: 0;
	}

	.muted {
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
