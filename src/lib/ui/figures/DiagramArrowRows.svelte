<!--
	A flow's arrow rows in the diagram rows editor (UX_FIX_PASS B10; Decisions log "UX pass Q13"):
	From and To are lists of the boxes above, the label is optional. An arrow keeps its cards while
	its two ends stay the same; moving it to another box makes a new arrow.
-->
<script lang="ts">
	import { X } from '@lucide/svelte';
	import type { DiagramDraft, DraftProblem } from '#lib/services/figure-edit.ts';
	import Button from '../primitives/Button.svelte';
	import Icon from '../primitives/Icon.svelte';
	import Input from '../primitives/Input.svelte';
	import Select from '../primitives/Select.svelte';
	import { addArrow, boxChoices, problemAt, removeArrow } from './draft-rows.ts';

	let {
		draft = $bindable(),
		problems = [],
		newKey
	}: {
		draft: DiagramDraft;
		problems?: readonly DraftProblem[];
		newKey: () => string;
	} = $props();

	const uid = $props.id();
	const choices = $derived(boxChoices(draft));
</script>

<section aria-labelledby="{uid}-arrows">
	<h3 id="{uid}-arrows">Arrows</h3>
	<ol>
		{#each draft.arrows as arrow, i (arrow.key)}
			{@const ends = [problemAt(problems, arrow.key, 'from'), problemAt(problems, arrow.key, 'to')]}
			<li class="row" data-draft-arrow={arrow.key}>
				<div class="fields">
					<div class="ends">
						<Select label="Arrow {i + 1} from" bind:value={arrow.from} options={choices} />
						<Select label="to" bind:value={arrow.to} options={choices} />
					</div>
					<Input label="Label (optional)" bind:value={arrow.label} data-arrow-label />
					{#each ends.filter((end) => end !== null) as problem (problem)}
						<p class="problem">{problem}</p>
					{/each}
				</div>
				<Button
					variant="ghost"
					size="icon"
					aria-label="Remove arrow {i + 1}"
					onclick={() => (draft = removeArrow(draft, arrow.key))}><Icon icon={X} /></Button
				>
			</li>
		{/each}
	</ol>
	<Button
		variant="secondary"
		paw={false}
		onclick={() => (draft = addArrow(draft, newKey()))}
		data-add-arrow>Add an arrow</Button
	>
</section>

<style>
	section {
		display: grid;
		justify-items: start;
		gap: var(--gap-md);
	}

	h3 {
		margin: 0;
		color: var(--text-strong);
		font-size: var(--type-body-size);
		font-weight: var(--type-strong-weight);
	}

	ol {
		display: grid;
		gap: var(--gap-sm);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--gap-sm);
		padding: var(--gap-sm) 0 var(--gap-md);
		border-bottom: var(--border-width) solid var(--line);
	}

	.fields {
		display: grid;
		gap: var(--gap-sm);
	}

	.ends {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gap-sm);
	}

	.problem {
		margin: 0;
		color: var(--wrong);
		font-size: var(--type-small-size);
	}
</style>
