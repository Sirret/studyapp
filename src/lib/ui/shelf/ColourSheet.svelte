<!--
	"Colour" from a book's menu (UX_FIX_PASS B4): the eight book colours (DESIGN §4.1) as named
	radio swatches, Save in the Sheet's pinned footer. The name says the colour, so the swatch is
	only a hint. Saving goes through `CourseService.setColor` (the caller's `onsave`).
-->
<script lang="ts">
	import { COURSE_COLORS, LIGHT_COVERS, type CourseColor } from '#lib/design/tokens.ts';
	import Sheet from '../components/Sheet.svelte';
	import Row from '../layout/Row.svelte';
	import Button from '../primitives/Button.svelte';

	let {
		open = $bindable(false),
		course,
		color,
		saving = false,
		onsave
	}: {
		open?: boolean;
		course: string;
		color: CourseColor;
		saving?: boolean;
		onsave: (color: CourseColor) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	let chosen = $state<CourseColor>(color);
	$effect(() => {
		if (open) chosen = color;
	});

	const nameOf = (value: CourseColor): string => value[0]?.toUpperCase() + value.slice(1);
</script>

<Sheet bind:open title={`Colour for ${course}`}>
	<fieldset>
		<legend>Book colour</legend>
		<div class="swatches">
			{#each COURSE_COLORS as value (value)}
				<label class="choice">
					<input type="radio" name="book-colour" {value} bind:group={chosen} />
					<span
						class="swatch"
						class:light={LIGHT_COVERS.includes(value)}
						style:--cover={`var(--course-${value})`}
						aria-hidden="true"
					></span>
					<span>{nameOf(value)}</span>
				</label>
			{/each}
		</div>
	</fieldset>
	{#snippet footer()}
		<Row gap="sm" justify="end">
			<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
			<Button loading={saving} onclick={() => onsave(chosen)} data-save-colour>Save colour</Button>
		</Row>
	{/snippet}
</Sheet>

<style>
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--gap-sm);
		color: var(--text-soft);
	}

	.swatches {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gap-sm);
	}

	.choice {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
		min-height: var(--touch-min);
		padding: var(--gap-xs) var(--gap-sm);
		border: var(--hairline) solid var(--line);
		border-radius: var(--r-sm);
		cursor: pointer;
	}

	.choice:has(input:checked) {
		border-color: var(--accent);
		outline: var(--hairline) solid var(--accent);
	}

	.choice:has(input:focus-visible) {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}

	.swatch {
		flex: 0 0 auto;
		width: var(--gap-xl);
		height: var(--gap-xl);
		border: var(--lamp-line-border);
		border-radius: var(--r-xs);
		background: var(--cover);
	}

	.swatch.light {
		border: var(--hairline) solid var(--outline);
	}
</style>
