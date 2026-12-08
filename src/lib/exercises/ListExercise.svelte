<!--
	List card (BUILD_PLAN §5.1 row listN; Decisions log "Phase 8.6 Q9", "Long lists: name N of M;
	full list optional"; mockup 05-quiz-list-card), under a "List card" stamp. Typed (`listAll`,
	`listN`): one box per item needed (N), "Add another" up to M; Enter moves to the next empty box,
	and on the last box checks. In Practice (`challenge`) a typed `listN` offers "Challenge: name
	all M", which opens all M boxes (grading is unchanged). After Check each box gets its mark — ✓
	counted, ~ typo (counted; shows the spelling), 2x duplicate (counted once), ✗ not on the list —
	and "The answer" lists every item, missed ones first. Tap-pick (`listPick`): the items mixed
	with other lists' items as chips; a paw trail counts the picks against N; after the verdict,
	picked chips show ✓ or ✕ and missed items are revealed. "Which is NOT in the list" (`listNot`)
	is a choose exercise, not this one.
-->
<script lang="ts">
	import type { ExerciseResponse, ExerciseVerdict, ListSpec } from '#lib/services/study-types.ts';
	import PawTrail from '#lib/ui/components/PawTrail.svelte';
	import Stamp from '#lib/ui/components/Stamp.svelte';
	import TapChip, { type ChipState } from '#lib/ui/components/TapChip.svelte';
	import Stack from '#lib/ui/layout/Stack.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Input from '#lib/ui/primitives/Input.svelte';
	import ListAnswer from './ListAnswer.svelte';
	import { markText, startingBoxes, type BoxMark } from './list-marks.ts';

	let {
		spec,
		verdict,
		challenge = false,
		response = $bindable(),
		onsubmit
	}: {
		spec: ListSpec;
		verdict: ExerciseVerdict | null;
		/** A Practice session: a typed `listN` offers "Challenge: name all M". */
		challenge?: boolean;
		response: ExerciseResponse | null;
		onsubmit: () => void;
	} = $props();

	// A new card remounts the component: N boxes, or the boxes of a response passed in (restored).
	// svelte-ignore state_referenced_locally
	let rows: string[] = $state(startingBoxes(response, spec.required));
	let refs: (HTMLInputElement | undefined)[] = $state([]);
	let picked: number[] = $state([]);
	let challenged = $state(false);

	const total = $derived(spec.items.length);
	const filled = $derived(rows.some((r) => r.trim() !== ''));
	const shown = $derived(Math.min(picked.length, spec.required));
	const open = $derived(verdict === null && rows.length < total);
	const offerChallenge = $derived(challenge && spec.kind === 'listN' && open && !challenged);
	const named = $derived(verdict?.list?.named ?? []);

	$effect(() => {
		if (spec.entry === 'type') {
			// Every box, empty ones too, so the marks line up with the boxes.
			response = filled ? { shape: 'list', typed: [...rows], picked: [] } : null;
		} else {
			response = picked.length === 0 ? null : { shape: 'list', typed: [], picked: [...picked] };
		}
	});
	$effect(() => {
		if (spec.entry === 'type' && verdict === null) refs[0]?.focus({ preventScroll: true });
	});

	/** Enter: the next empty box, or check once every box is filled. */
	function enter(): void {
		if (verdict !== null) return;
		const empty = rows.findIndex((r) => r.trim() === '');
		if (empty >= 0) refs[empty]?.focus();
		else if (response) onsubmit();
	}

	/** One more box (up to M), focused. */
	function addBox(): void {
		rows = [...rows, ''];
		queueMicrotask(() => refs[rows.length - 1]?.focus());
	}

	/** The Practice challenge: all M boxes. */
	function startChallenge(): void {
		challenged = true;
		rows = [...rows, ...Array.from({ length: total - rows.length }, () => '')];
	}

	function markOf(i: number): BoxMark | null {
		const entry = verdict?.list?.entries.find((e) => e.index === i);
		return entry ? markText(entry, spec.items) : null;
	}

	function toggle(i: number): void {
		picked = picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i];
	}

	function stateOf(i: number): ChipState {
		const isPicked = picked.includes(i);
		if (verdict === null) return isPicked ? 'selected' : 'default';
		const right = spec.correct.includes(i);
		if (isPicked) return right ? 'correct' : 'wrong';
		return right ? 'revealed' : 'default';
	}
</script>

<Stack gap="md">
	<span class="stamp"><Stamp text="List card" /></span>
	{#if spec.entry === 'type'}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				enter();
			}}
		>
			<Stack gap="sm">
				{#each rows as _row, i (i)}
					{@const mark = markOf(i)}
					<div class="box" data-list-box={i}>
						<Input
							label="Item {i + 1} of {rows.length}"
							hideLabel
							bind:value={rows[i]}
							bind:ref={refs[i]}
							disabled={verdict !== null}
							placeholder="Item {i + 1}"
							enterkeyhint={i === rows.length - 1 ? 'done' : 'next'}
							data-list-row={i}
						/>
						{#if mark}
							<span class="mark {mark.kind}" data-list-mark={mark.kind}>
								<span aria-hidden="true">{mark.symbol}</span>
								<span class="sr-only">{mark.label}</span>
							</span>
						{/if}
					</div>
					{#if mark?.spelling}
						<p class="spelling" data-list-spelling={i}>Spelled <em>{mark.spelling}</em></p>
					{/if}
				{/each}
			</Stack>
			<button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
		</form>
		{#if open}
			<div class="more">
				<Button variant="ghost" onclick={addBox} data-list-add>Add another</Button>
				{#if offerChallenge}
					<Button variant="ghost" onclick={startChallenge} data-list-challenge>
						Challenge: name all {total}
					</Button>
				{/if}
			</div>
		{/if}
		{#if verdict}
			{#if challenged}
				<p class="challenge" data-challenge-result>
					{named.length === total ? `All ${total} named` : `${named.length} of ${total} named`}
				</p>
			{/if}
			<ListAnswer items={spec.items} {named} />
		{/if}
	{:else}
		<PawTrail
			total={spec.required}
			current={shown}
			label="{picked.length} of {spec.required} picked"
			meta="{picked.length}/{spec.required}"
		/>
		<div class="chips" role="group" aria-label="Items to pick">
			{#each spec.options as option, i (i)}
				<span data-option-index={i}>
					<TapChip
						text={option.text}
						state={stateOf(i)}
						disabled={verdict !== null}
						onclick={() => toggle(i)}
					/>
				</span>
			{/each}
		</div>
	{/if}
</Stack>

<style>
	.stamp {
		justify-self: start;
	}

	.chips,
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--gap-sm);
	}

	.box {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: var(--gap-sm);
	}

	.mark {
		min-width: var(--touch-min);
		text-align: center;
		font-family: var(--font-body);
		font-size: var(--type-heading-size);
		font-weight: var(--type-strong-weight);
	}

	.right,
	.typo,
	.duplicate {
		color: var(--correct);
	}

	.wrong {
		color: var(--wrong);
	}

	.spelling,
	.challenge {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}
</style>
