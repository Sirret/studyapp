<!--
	Reader (DESIGN §10 Reader, §12; mockups 03-reader and 08-desktop-reader): one section of a
	topic. The text sits at a reading measure, with each section term underlined (KeyTerm) where it
	first appears. Columns follow the window's breakpoints (DESIGN §10): from `--wide` the topic's
	section outline (220 px) | the text | key terms and tip (260 px); from `--desktop` the text and
	the side column, with the outline in a "Sections" Sheet; on a phone one column with the tip
	above the next button. A section the chatbot wrote (source `generated`) carries an "Added by
	the chatbot" stamp. `footer` holds the next action. Reading is quiet: no sounds and no Yuki in
	the text (DESIGN §8, §9).
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { markSection } from '../reader/mark-terms.ts';
	import Button from '../primitives/Button.svelte';
	import KeyTerm from './KeyTerm.svelte';
	import PawRing, { type RingState } from './PawRing.svelte';
	import Sheet from './Sheet.svelte';
	import Stamp from './Stamp.svelte';
	import TrapAside from './TrapAside.svelte';

	type OutlineItem = { title: string; state: RingState; label?: string };

	let {
		title,
		text,
		tip = null,
		terms = [],
		generated = false,
		outlineTitle,
		outline = [],
		footer
	}: {
		title: string | null;
		text: string;
		tip?: string | null;
		terms?: string[];
		generated?: boolean;
		/** The topic name heading the outline column. */
		outlineTitle?: string;
		outline?: OutlineItem[];
		footer?: Snippet;
	} = $props();

	const paragraphs = $derived(markSection(text, terms));
	let sections = $state(false);
</script>

{#snippet outlineList()}
	{#if outlineTitle}<p class="outline-title">{outlineTitle}</p>{/if}
	<ol>
		{#each outline as item, i (i)}
			<li aria-current={item.state === 'current' ? 'step' : undefined}>
				<PawRing state={item.state} label={item.label} small />
				<span>{item.title}</span>
			</li>
		{/each}
	</ol>
{/snippet}

<div data-reader>
	<div class="reader" class:has-outline={outline.length > 0}>
		{#if outline.length > 0}
			<nav class="outline" aria-label="Sections">{@render outlineList()}</nav>
		{/if}

		<article class="text">
			{#if outline.length > 0}
				<span class="sections-button">
					<Button variant="ghost" onclick={() => (sections = true)} data-reader-sections>
						Sections
					</Button>
				</span>
			{/if}
			{#if title}<h1>{title}</h1>{/if}
			{#if generated}<span class="stamp"><Stamp text="Added by the chatbot" dashed /></span>{/if}
			{#each paragraphs as segments, p (p)}
				<p class="para">
					{#each segments as segment, s (s)}
						{#if segment.term}<KeyTerm>{segment.text}</KeyTerm>{:else}{segment.text}{/if}
					{/each}
				</p>
			{/each}
			{#if tip}
				<div class="tip-inline" data-reader-tip>
					<TrapAside label="Tip"><p class="tip">{tip}</p></TrapAside>
				</div>
			{/if}
			{#if footer}<div class="footer">{@render footer()}</div>{/if}
		</article>

		{#if terms.length > 0 || tip}
			<aside class="side" aria-label="Key terms and tip">
				{#if terms.length > 0}
					<div class="terms">
						<p class="side-title">Key terms</p>
						<ul>
							{#each terms as term (term)}<li>{term}</li>{/each}
						</ul>
					</div>
				{/if}
				{#if tip}
					<TrapAside label="Tip"><p class="tip">{tip}</p></TrapAside>
				{/if}
			</aside>
		{/if}
	</div>
</div>

{#if outline.length > 0}
	<Sheet bind:open={sections} title="Sections">
		<div class="outline-sheet" data-reader-outline-sheet>{@render outlineList()}</div>
	</Sheet>
{/if}

<style>
	.reader {
		display: grid;
		gap: var(--gap-xl);
	}

	.outline,
	.side,
	.sections-button {
		display: none;
	}

	.text {
		display: grid;
		gap: var(--gap-md);
		max-width: var(--measure-reading);
	}

	.sections-button {
		justify-self: start;
	}

	.outline-title,
	.side-title {
		margin: 0;
		color: var(--text-soft);
		font-family: var(--font-label);
		font-size: var(--type-label-size);
		font-weight: var(--type-label-weight);
		letter-spacing: var(--type-label-tracking-wide);
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: var(--type-title-size);
		line-height: var(--type-title-leading);
		font-weight: var(--type-title-weight);
	}

	.stamp {
		justify-self: start;
	}

	.para {
		margin: 0;
		color: var(--text);
		font-size: var(--type-reading-size);
		line-height: var(--type-reading-leading);
		overflow-wrap: break-word;
	}

	.footer {
		display: grid;
		gap: var(--gap-sm);
		margin-top: var(--gap-md);
	}

	.tip {
		margin: 0;
	}

	ol,
	ul {
		display: grid;
		gap: var(--gap-sm);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.outline,
	.outline-sheet {
		gap: var(--gap-sm);
	}

	.outline-sheet {
		display: grid;
	}

	li[aria-current] {
		color: var(--text);
		font-weight: var(--type-strong-weight);
	}

	.outline li,
	.outline-sheet li {
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
	}

	.outline li:not([aria-current]),
	.outline-sheet li:not([aria-current]) {
		color: var(--text-soft);
	}

	.terms {
		display: grid;
		gap: var(--gap-sm);
		padding: var(--gap-lg);
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-md);
		background: var(--surface);
	}

	.terms li {
		font-size: var(--type-small-size);
		font-weight: var(--type-strong-weight);
		line-height: var(--type-small-leading);
	}

	/* DESIGN §10: from --desktop the text and a side column (key terms + tip); the outline in a Sheet. */
	@media (--desktop) {
		.reader {
			grid-template-columns: minmax(0, var(--measure-reading)) minmax(0, var(--reader-side-width));
			align-items: start;
		}

		.side {
			display: grid;
			align-content: start;
			gap: var(--gap-lg);
		}

		.tip-inline {
			display: none;
		}

		.sections-button {
			display: block;
		}
	}

	/* DESIGN §10: from --wide three columns, outline 220 | text | key terms + tip 260. */
	@media (--wide) {
		.reader.has-outline {
			grid-template-columns:
				minmax(0, var(--reader-outline-width)) minmax(0, var(--measure-reading))
				minmax(0, var(--reader-side-width));
		}

		.outline {
			display: grid;
			align-content: start;
		}

		.has-outline .text {
			grid-column: 2;
		}

		.has-outline .side {
			grid-column: 3;
		}

		.sections-button {
			display: none;
		}
	}
</style>
