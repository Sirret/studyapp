<!--
	Card (DESIGN §6, §7): paper-raised on the paper page, a 1 px line-strong border, the one soft
	shadow and the medium radius; padding 16 px phone, 20 px desktop (`--card-padding`). `raised`
	swaps the soft shadow for the flat printed one (hanging tags, sticky notes). An optional book
	colour stripe runs along the top. At most one motif and one eyebrow per card.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { CourseColor } from '#lib/design/tokens.ts';

	type Props = {
		stripe?: CourseColor;
		padding?: 'md' | 'lg' | 'none';
		raised?: boolean;
		tag?: 'div' | 'section' | 'article';
		label?: string;
		children: Snippet;
	};

	let { stripe, padding = 'md', raised = false, tag = 'div', label, children }: Props = $props();
</script>

<svelte:element
	this={tag}
	class="card pad-{padding}"
	class:raised
	style:--card-stripe={stripe ? `var(--course-${stripe})` : undefined}
	class:striped={stripe !== undefined}
	aria-label={label}
>
	{@render children()}
</svelte:element>

<style>
	.card {
		--card-bg: var(--surface);
		--card-pad: var(--card-padding);

		position: relative;
		overflow: hidden;
		padding: var(--card-pad);
		border: var(--card-border);
		border-radius: var(--r-md);
		background: var(--card-bg);
		box-shadow: var(--shadow-soft);
		color: var(--text);
	}

	.raised {
		box-shadow: var(--shadow-raised);
	}

	.pad-lg {
		--card-pad: var(--gap-xl);
	}

	.pad-none {
		--card-pad: 0;
	}

	.striped {
		padding-top: calc(var(--card-pad) + var(--size-px-4));
	}

	.striped::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: var(--size-px-4);
		background: var(--card-stripe);
	}
</style>
