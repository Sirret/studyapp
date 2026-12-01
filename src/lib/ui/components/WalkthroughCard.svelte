<!--
	WalkthroughCard (DESIGN §7, §9; UX_FIX_PASS B2): a small YukiSays card for the first-run
	walkthrough, one step at a time: "Step N of 4", Next (Done on the last step) and Skip. It sits in
	the page like any card: never modal, never covering the screen, and the screen around it works.
	Yuki's words are announced politely when the step changes. `step` is 1-based.
-->
<script lang="ts">
	import Button from '../primitives/Button.svelte';
	import Card from '../primitives/Card.svelte';
	import YukiSays from './YukiSays.svelte';

	let {
		step,
		total,
		text,
		yuki = true,
		onnext,
		onskip
	}: {
		step: number;
		total: number;
		text: string;
		yuki?: boolean;
		onnext: () => void;
		onskip: () => void;
	} = $props();

	const last = $derived(step >= total);
</script>

<aside class="walkthrough" aria-label="Getting started">
	<Card>
		<div aria-live="polite">
			<YukiSays {text} size={56} {yuki}>
				<div class="foot">
					<span class="count">Step {step} of {total}</span>
					<span class="actions">
						{#if !last}<Button variant="ghost" onclick={onskip}>Skip</Button>{/if}
						<Button variant="secondary" paw={false} onclick={onnext}
							>{last ? 'Done' : 'Next'}</Button
						>
					</span>
				</div>
			</YukiSays>
		</div>
	</Card>
</aside>

<style>
	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--gap-sm);
	}

	.count {
		color: var(--text-soft);
		font-size: var(--type-caption-size);
		line-height: var(--leading-ui);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
	}
</style>
