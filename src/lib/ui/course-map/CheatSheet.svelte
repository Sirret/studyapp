<!--
	The cheat sheet (PROMPTS §3 @cheat; DESIGN §10 Course page, §12 "Cheat sheet"): the one table
	that answers most exam questions across the course, in a Sheet (never inline on the course page).
	A wide table scrolls sideways inside its frame. "Close" is pinned at the bottom and takes the first
	focus, so the sheet opens at its title (Chrome would otherwise focus the scrollable frame and
	scroll the title away) and a phone has a large target to close it. Tokens only.
-->
<script lang="ts">
	import type { CourseMap } from '#lib/db/schemas/course.ts';
	import Sheet from '../components/Sheet.svelte';
	import Button from '../primitives/Button.svelte';

	let {
		open = $bindable(false),
		cheat
	}: { open?: boolean; cheat: NonNullable<CourseMap['cheat']> } = $props();
</script>

<Sheet bind:open title={cheat.name}>
	<div class="scroll" data-cheat-sheet>
		<table>
			<thead>
				<tr>
					<th scope="col"><span class="sr-only">Attribute</span></th>
					{#each cheat.items as item (item)}
						<th scope="col">{item}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each cheat.rows as row (row.attribute)}
					<tr>
						<th scope="row">{row.attribute}</th>
						{#each row.values as value, index (index)}
							<td>{value}</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	{#snippet footer()}
		<Button variant="secondary" full autofocus onclick={() => (open = false)} data-close-cheat-sheet
			>Close</Button
		>
	{/snippet}
</Sheet>

<style>
	.scroll {
		overflow-x: auto;
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-sm);
		background: var(--surface);
	}

	table {
		border-collapse: collapse;
		width: 100%;
		font-family: var(--font-body);
		font-size: var(--type-small-size);
		line-height: var(--type-small-leading);
		color: var(--text);
	}

	th,
	td {
		padding: var(--gap-xs) var(--gap-sm);
		border-bottom: var(--hairline) solid var(--line-strong);
		text-align: start;
		vertical-align: top;
	}

	/* One Courier eyebrow per section (DESIGN §5): the column heads are plain sentence case. */
	thead th {
		font-weight: var(--type-strong-weight);
		color: var(--text-soft);
		background: var(--surface-sunk);
	}

	tbody th {
		font-weight: var(--type-strong-weight);
		color: var(--text-strong);
	}

	tbody tr:last-child th,
	tbody tr:last-child td {
		border-bottom: none;
	}
</style>
