<!--
	The diagram rows editor (UX_FIX_PASS B10; Decisions log "UX pass Q13"): a stack is one row per
	layer (name and what it does) with add, remove, up and down; a flow is box rows (name and
	description) plus arrow rows (From and To lists, an optional label). A row keeps its node ID,
	so renaming a box here keeps its cards. `problems` come from a save that was refused.
-->
<script lang="ts">
	import { ArrowDown, ArrowUp, X } from '@lucide/svelte';
	import type { DiagramDraft, DraftProblem } from '#lib/services/figure-edit.ts';
	import Button from '../primitives/Button.svelte';
	import Icon from '../primitives/Icon.svelte';
	import Input from '../primitives/Input.svelte';
	import DiagramArrowRows from './DiagramArrowRows.svelte';
	import { addBox, moveBox, problemAt, removeBox } from './draft-rows.ts';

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
	const stack = $derived(draft.kind === 'stack');
	const thing = $derived(stack ? 'Layer' : 'Box');
	const nameOf = (label: string, n: number): string =>
		label.trim() || `${thing.toLowerCase()} ${n}`;
	const whole = $derived(problems.filter((p) => p.key === null));
</script>

<div class="rows" data-diagram-rows={draft.kind}>
	<section aria-labelledby="{uid}-boxes">
		<h3 id="{uid}-boxes">{stack ? 'Layers, top first' : 'Boxes'}</h3>
		<ol>
			{#each draft.boxes as box, i (box.key)}
				{@const problem = problemAt(problems, box.key, 'label')}
				<li class="row" data-draft-box={box.key}>
					<div class="fields">
						<Input
							label="{thing} {i + 1}"
							bind:value={box.label}
							aria-invalid={problem ? 'true' : undefined}
							aria-describedby={problem ? `${uid}-${box.key}` : undefined}
							data-box-name
						/>
						<Input
							label={stack ? 'What it does (optional)' : 'Description (optional)'}
							bind:value={box.role}
							data-box-role
						/>
						{#if problem}<p class="problem" id="{uid}-{box.key}">{problem}</p>{/if}
					</div>
					<div class="actions">
						{#if stack}
							<Button
								variant="ghost"
								size="icon"
								disabled={i === 0}
								aria-label="Move {nameOf(box.label, i + 1)} up"
								onclick={() => (draft = moveBox(draft, box.key, -1))}
								><Icon icon={ArrowUp} /></Button
							>
							<Button
								variant="ghost"
								size="icon"
								disabled={i === draft.boxes.length - 1}
								aria-label="Move {nameOf(box.label, i + 1)} down"
								onclick={() => (draft = moveBox(draft, box.key, 1))}
								><Icon icon={ArrowDown} /></Button
							>
						{/if}
						<Button
							variant="ghost"
							size="icon"
							aria-label="Remove {nameOf(box.label, i + 1)}"
							onclick={() => (draft = removeBox(draft, box.key))}
							data-remove-box><Icon icon={X} /></Button
						>
					</div>
				</li>
			{/each}
		</ol>
		<Button
			variant="secondary"
			paw={false}
			onclick={() => (draft = addBox(draft, newKey()))}
			data-add-box>{stack ? 'Add a layer' : 'Add a box'}</Button
		>
	</section>

	{#if !stack}
		<DiagramArrowRows bind:draft {problems} {newKey} />
	{/if}

	{#each whole as problem (problem.message)}
		<p class="problem" role="alert">{problem.message}</p>
	{/each}
</div>

<style>
	.rows,
	section {
		display: grid;
		gap: var(--gap-md);
	}

	section {
		justify-items: start;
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
		gap: var(--gap-sm);
		padding: var(--gap-sm) 0 var(--gap-md);
		border-bottom: var(--border-width) solid var(--line);
	}

	.fields {
		display: grid;
		gap: var(--gap-sm);
	}

	.actions {
		display: grid;
		align-content: start;
	}

	.problem {
		margin: 0;
		color: var(--wrong);
		font-size: var(--type-small-size);
	}
</style>
