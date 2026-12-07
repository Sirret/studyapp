<!--
	The resume prompt for a reply that stopped at a topic break (PROMPTS §2): a copy button, the
	result of the copy, and the prompt itself folded away to copy by hand. Shown on the import's
	Check and Done steps.
-->
<script lang="ts">
	import { copyText } from '#lib/util/clipboard.ts';
	import Disclosure from '../components/Disclosure.svelte';
	import Stack from '../layout/Stack.svelte';
	import Button from '../primitives/Button.svelte';

	let { prompt }: { prompt: string } = $props();
	let note = $state('');

	/** Copies the resume prompt; the text is also shown below, so it can be copied by hand. */
	async function copy(): Promise<void> {
		note = (await copyText(prompt))
			? 'Copied. Paste it into a new chat with your chatbot.'
			: 'Copying was blocked. Open "Show the resume prompt" below and copy it by hand.';
	}
</script>

<Stack gap="sm">
	<Button variant="secondary" full onclick={copy}>Copy the resume prompt</Button>
	{#if note}<p class="muted" role="status">{note}</p>{/if}
	<Disclosure summary="Show the resume prompt" preformatted>{prompt}</Disclosure>
</Stack>

<style>
	.muted {
		margin: 0;
		color: var(--text-soft);
		font-size: var(--type-small-size);
	}
</style>
