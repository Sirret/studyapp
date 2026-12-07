<!--
	Import step 3, Paste the reply (UX_FIX_PASS B6): the chatbot's text, plus images or a .zip, or a
	photo. Images are prepared (resized, encoded off the page where the browser allows) as they
	come in; a pasted screenshot gets a name a block can refer to. A paste with text tells the page
	(`onpastedText`), which checks it straight away (BUILD_PLAN §10 row 8.5, preview on paste).
	The page owns `text` and `images`, so going back to this step loses nothing.
-->
<script lang="ts">
	import type { ImageSource, PreparedImage } from '#lib/services/import-service.ts';
	import { importService } from '#lib/services/import-wiring.ts';
	import Row from '../layout/Row.svelte';
	import Stack from '../layout/Stack.svelte';
	import FileButton from '../primitives/FileButton.svelte';
	import TextArea from '../primitives/TextArea.svelte';

	let {
		text = $bindable(''),
		images = $bindable([]),
		busy = $bindable(false),
		ref = $bindable(),
		onchanged,
		onpastedText,
		onnotice
	}: {
		text?: string;
		images?: PreparedImage[];
		busy?: boolean;
		ref?: HTMLTextAreaElement;
		/** The text or the images changed, so an earlier check is out of date. */
		onchanged: () => void;
		/** Text was pasted in (after the box updated). */
		onpastedText: () => void;
		onnotice: (message: string) => void;
	} = $props();

	let imageErrors = $state.raw<string[]>([]);
	/** "Preparing images 2 of 5" while images are encoded. */
	let imageProgress = $state<{ done: number; total: number } | null>(null);
	let pastedText = false;
	let pasteCount = 0;

	/** Prepares images and adds them, replacing any earlier image with the same name. */
	async function addImages(sources: ImageSource[]): Promise<void> {
		busy = true;
		imageProgress = sources.length > 0 ? { done: 0, total: sources.length } : null;
		const prepared = await importService.prepareImages(sources, (done, total) => {
			imageProgress = { done, total };
		});
		imageProgress = null;
		const names = new Set(prepared.images.map((image) => image.fileName));
		images = [...images.filter((image) => !names.has(image.fileName)), ...prepared.images];
		imageErrors = prepared.errors;
		busy = false;
		onchanged();
	}

	async function openZip(file: File): Promise<ImageSource[]> {
		const zip = importService.openZip(new Uint8Array(await file.arrayBuffer()));
		if (!zip.ok) {
			onnotice(`${file.name}: ${zip.error}`);
			return [];
		}
		text = zip.value.text;
		onnotice(`Loaded the text from ${file.name} into the box below.`);
		return zip.value.images;
	}

	async function attachFiles(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const sources: ImageSource[] = [];
		for (const file of input.files ?? []) {
			if (file.name.toLowerCase().endsWith('.zip')) sources.push(...(await openZip(file)));
			else sources.push({ name: file.name, blob: file });
		}
		input.value = '';
		await addImages(sources);
	}

	/** A pasted screenshot has no useful name, so give it one a block can refer to. */
	function pasteImages(event: ClipboardEvent): void {
		if (event.clipboardData?.getData('text/plain')) pastedText = true;
		const files = [...(event.clipboardData?.files ?? [])].filter((file) =>
			file.type.startsWith('image/')
		);
		if (files.length === 0) return;
		// Spreadsheets and web pages paste text and a picture together: keep the text then.
		if (!event.clipboardData?.getData('text/plain')) event.preventDefault();
		void addImages(
			files.map((file) => {
				pasteCount += 1;
				const extension = file.type.split('/')[1] ?? 'png';
				return { name: `pasted-${pasteCount}.${extension}`, blob: file };
			})
		);
	}

	function textChanged(): void {
		onchanged();
		if (pastedText) {
			pastedText = false;
			if (text.trim() !== '') onpastedText();
		}
	}
</script>

<Stack gap="md">
	<TextArea
		label="Paste the chatbot's text"
		bind:ref
		bind:value={text}
		oninput={textChanged}
		onpaste={pasteImages}
		rows={12}
	/>
	<Row gap="sm">
		<FileButton
			label="Attach images or a .zip"
			accept="image/*,.zip"
			multiple
			onchange={attachFiles}
		/>
		<FileButton
			label="Take a photo"
			accept="image/*"
			capture="environment"
			onchange={attachFiles}
		/>
	</Row>
	{#if imageProgress}
		<p role="status">Preparing images {imageProgress.done} of {imageProgress.total}…</p>
	{/if}
	{#if images.length > 0}
		<p>Attached: {images.map((image) => image.fileName).join(', ')}</p>
	{/if}
	{#each imageErrors as error (error)}
		<p role="alert">{error}</p>
	{/each}
</Stack>

<style>
	p {
		margin: 0;
	}
</style>
