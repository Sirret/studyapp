<!-- PromptIntake (PROMPTS §2): the goal (Learn it / Cram), the own-notes tick and the optional syllabus, then the one prompt to copy. The prompt is built
     from the answers (buildPrompt), so the chatbot gets the GOAL block that matches them. -->
<script lang="ts">
	import {
		buildPrompt,
		IMAGES_TIP,
		PDF_TIP,
		VISIBLE_GOALS,
		type Intake
	} from '#lib/services/import-wiring.ts';
	import { copyText } from '#lib/util/clipboard.ts';
	import Disclosure from '#lib/ui/components/Disclosure.svelte';
	import Stack from '#lib/ui/layout/Stack.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Checkbox from '#lib/ui/primitives/Checkbox.svelte';
	import Segmented from '#lib/ui/primitives/Segmented.svelte';
	import TextArea from '#lib/ui/primitives/TextArea.svelte';

	let {
		onCopied,
		intake = $bindable()
	}: {
		/** Called after the copy attempt: true when the clipboard took the prompt. */
		onCopied: (copied: boolean) => void;
		/** The answers; the page keeps them, so going back to this step loses nothing. */
		intake: Intake;
	} = $props();

	const prompt = $derived(buildPrompt(intake));

	async function copy(): Promise<void> {
		onCopied(await copyText(prompt));
	}
</script>

<Stack gap="md">
	<Segmented
		label="What do you want?"
		options={VISIBLE_GOALS}
		value={intake.goal}
		onchange={(goal) => (intake.goal = goal)}
	/>
	<Checkbox bind:checked={intake.ownNotes}>These are my own notes or summary</Checkbox>
	<TextArea
		label="Anything that shows what's examined? (optional)"
		bind:value={intake.syllabus}
		rows={3}
	/>
	<p>{PDF_TIP}</p>
	<p>{IMAGES_TIP}</p>
	<Button variant="secondary" full onclick={copy}>Copy the chatbot prompt</Button>
	<Disclosure summary="Show the prompt" preformatted>{prompt}</Disclosure>
</Stack>
