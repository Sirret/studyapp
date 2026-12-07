<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { SvelteMap } from 'svelte/reactivity';
	import type { CourseId, Placement } from '#lib/db/schemas/common.ts';
	import type { Course } from '#lib/db/schemas/course.ts';
	import type { ImportPreview, PreparedImage, TopicChoice } from '#lib/services/import-service.ts';
	import {
		buildFixPrompt,
		coursesRecentFirst,
		importService,
		promptGoal,
		type Intake
	} from '#lib/services/import-wiring.ts';
	import { DEFAULT_IMPORT_GOAL } from '#lib/config/defaults.ts';
	import { countOf } from '#lib/util/plural.ts';
	import { ArrowLeft } from '@lucide/svelte';
	import Banner from '#lib/ui/components/Banner.svelte';
	import Stepper from '#lib/ui/components/Stepper.svelte';
	import ImportCourseStep from '#lib/ui/import-screen/ImportCourseStep.svelte';
	import ImportDone from '#lib/ui/import-screen/ImportDone.svelte';
	import ImportPasteStep from '#lib/ui/import-screen/ImportPasteStep.svelte';
	import ImportPreviewPanel from '#lib/ui/import-screen/ImportPreviewPanel.svelte';
	import ImportStep from '#lib/ui/import-screen/ImportStep.svelte';
	import ImportTopics from '#lib/ui/import-screen/ImportTopics.svelte';
	import PromptIntake from '#lib/ui/import-screen/PromptIntake.svelte';
	import {
		backTarget,
		canContinue,
		doneKind,
		IMPORT_STEPS,
		STEP,
		topicsToChoose,
		type DoneInfo,
		type ImportStepIndex
	} from '#lib/ui/import-screen/import-steps.ts';
	import { selectLine } from '#lib/ui/import-screen/select-line.ts';
	import Row from '#lib/ui/layout/Row.svelte';
	import Screen from '#lib/ui/layout/Screen.svelte';
	import Stack from '#lib/ui/layout/Stack.svelte';
	import TopBar from '#lib/ui/layout/TopBar.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Icon from '#lib/ui/primitives/Icon.svelte';

	// `raw`: IndexedDB can't store Svelte's reactive proxies, and these hold Blobs that reach it.
	let courses = $state.raw<Course[]>([]);
	/** The picked course; '' = "New course" (the default); `?course=<id>` picks that course. */
	let picked = $state('');
	let newCourseName = $state('');
	let text = $state('');
	let images = $state.raw<PreparedImage[]>([]);
	let preview = $state.raw<ImportPreview | undefined>();
	/** The intake (PROMPTS §2); the commit saves its goal on the course map. */
	let intake = $state<Intake>({ goal: DEFAULT_IMPORT_GOAL, ownNotes: false, syllabus: '' });
	const placements = new SvelteMap<string, Placement>();
	/** Where each topic goes on re-import, by imported topic name (Decisions "UX pass Q7"). */
	const choices = new SvelteMap<string, TopicChoice>();
	let notice = $state('');
	/** What the last import did, for the Done step; cleared by any new work. */
	let added = $state<DoneInfo | null>(null);
	let isBusy = $state(false);
	let textArea: HTMLTextAreaElement | undefined = $state();
	let step = $state<ImportStepIndex>(STEP.course);
	/** Set once the student moves between steps, so the new step's heading takes focus. */
	let moved = $state(false);

	const stepState = $derived({
		courseReady: picked !== '' || newCourseName.trim() !== '',
		hasText: text.trim() !== '',
		hasPreview: preview !== undefined,
		added: added !== null
	});
	const toChoose = $derived(preview ? topicsToChoose(preview.topics, choices) : []);

	onMount(async () => {
		courses = await coursesRecentFirst();
		const from = new URLSearchParams(location.search).get('course');
		picked = courses.some((course) => course.id === from) ? (from ?? '') : '';
	});

	function go(index: ImportStepIndex): void {
		if (index !== STEP.done) added = null;
		notice = '';
		moved = true;
		step = index;
	}

	function changed(): void {
		preview = undefined;
		added = null;
	}

	function promptCopied(copied: boolean): void {
		notice = copied
			? 'Prompt copied. Paste it into your own chatbot with your notes.'
			: 'Copying was blocked. Open "Show the prompt" below and copy it by hand.';
	}

	/** The picked course, creating the new one first (only now, so no empty course is left behind). */
	async function ensureCourse(): Promise<CourseId | undefined> {
		if (picked !== '') return picked as CourseId;
		const name = newCourseName.trim();
		if (name === '') return undefined;
		const course = await importService.createCourse(name);
		courses = [course, ...courses];
		picked = course.id;
		newCourseName = '';
		return course.id;
	}

	async function checkImport(): Promise<void> {
		if (!canContinue(STEP.paste, stepState) || isBusy) return;
		isBusy = true;
		const courseId = await ensureCourse();
		if (courseId) {
			preview = await importService.preview(courseId, text, images);
			choices.clear();
			go(STEP.check);
		}
		isBusy = false;
	}

	async function commitImport(): Promise<void> {
		if (!preview || picked === '') return;
		const courseId = picked as CourseId;
		isBusy = true;
		const goal = promptGoal(intake);
		const result = await importService.commit(courseId, preview, placements, goal, choices);
		isBusy = false;
		if (!result.ok) {
			notice = result.error;
			return;
		}
		const { notes, cards, topics, toPlace } = result.value;
		const done: DoneInfo = {
			courseId,
			flagged: preview.checked.length > 0 || preview.starredGaps.length > 0,
			toPlace: toPlace ?? [],
			ended: doneKind(preview.status) === 'ended',
			resumePrompt: preview.resumePrompt ?? null
		};
		text = '';
		images = [];
		preview = undefined;
		placements.clear();
		choices.clear();
		go(STEP.done);
		added = done;
		notice = `Added ${countOf(notes, 'note')} and ${countOf(cards, 'card')} across ${countOf(topics, 'topic')}.`;
	}

	/** Back to an empty paste box for the next chatbot reply, same course. */
	async function importMore(): Promise<void> {
		go(STEP.paste);
		await tick();
		textArea?.focus();
	}

	/** Opens the paste step with that line of the text selected. */
	async function jumpToLine(line: number): Promise<void> {
		go(STEP.paste);
		await tick();
		if (textArea) selectLine(textArea, line);
	}

	const back = (): void => go(backTarget((step - 1) as ImportStepIndex, stepState));
</script>

<svelte:head>
	<title>Import</title>
</svelte:head>

{#snippet banner()}
	{#if notice}<Banner tone="success">{notice}</Banner>{/if}
{/snippet}

{#snippet backButton()}
	<Button variant="ghost" onclick={back} data-import-back>Back</Button>
{/snippet}

<Screen>
	{#snippet top()}
		<TopBar title="Import">
			{#snippet leading()}
				<Button variant="ghost" size="icon" href={resolve('/')} aria-label="Back">
					<Icon icon={ArrowLeft} size="nav" />
				</Button>
			{/snippet}
		</TopBar>
	{/snippet}

	<Stack gap="lg">
		<Stepper
			steps={IMPORT_STEPS}
			current={step}
			label="Import steps"
			onback={(index) => go(backTarget(index as ImportStepIndex, stepState))}
		/>

		{#if step === STEP.course}
			<ImportStep title="Which course are these notes for?" focus={moved}>
				<ImportCourseStep {courses} bind:picked bind:newCourseName onchange={changed} />
				{#snippet actions()}
					<Button full disabled={!stepState.courseReady} onclick={() => go(STEP.prompt)}>
						Next
					</Button>
				{/snippet}
			</ImportStep>
		{:else if step === STEP.prompt}
			<ImportStep title="Copy the prompt into your chatbot" focus={moved}>
				<PromptIntake onCopied={promptCopied} bind:intake />
				{@render banner()}
				{#snippet actions()}
					<Row gap="sm" justify="end">
						{@render backButton()}
						<Button onclick={() => go(STEP.paste)}>Next</Button>
					</Row>
				{/snippet}
			</ImportStep>
		{:else if step === STEP.paste}
			<ImportStep title="Paste its reply" focus={moved}>
				<ImportPasteStep
					bind:text
					bind:images
					bind:busy={isBusy}
					bind:ref={textArea}
					onchanged={changed}
					onpastedText={checkImport}
					onnotice={(message) => (notice = message)}
				/>
				{@render banner()}
				{#snippet actions()}
					<Row gap="sm" justify="end">
						{@render backButton()}
						<Button disabled={!canContinue(STEP.paste, stepState) || isBusy} onclick={checkImport}>
							Check
						</Button>
					</Row>
				{/snippet}
			</ImportStep>
		{:else if step === STEP.check && preview}
			<ImportStep
				title="Check what will be added"
				focus={moved}
				note={toChoose[0] ? `Choose where “${toChoose[0]}” goes, then add.` : ''}
			>
				<ImportPreviewPanel
					{preview}
					onJumpToLine={jumpToLine}
					fixPrompt={buildFixPrompt(preview.errors, text)}
				/>
				{#if preview.topics.length > 0}
					<ImportTopics
						topics={preview.topics}
						{placements}
						{choices}
						onPlacement={(name, placement) => placements.set(name, placement)}
						onChoice={(name, choice) => choices.set(name, choice)}
					/>
				{/if}
				{@render banner()}
				{#snippet actions()}
					<Row gap="sm" justify="end">
						{@render backButton()}
						<Button
							disabled={!preview?.topics.length || toChoose.length > 0 || isBusy}
							onclick={commitImport}
						>
							Add to course
						</Button>
					</Row>
				{/snippet}
			</ImportStep>
		{:else if step === STEP.done && added}
			<ImportStep title="Done" focus={moved}>
				{@render banner()}
				<ImportDone {...added} onImportMore={importMore} />
			</ImportStep>
		{/if}
	</Stack>
</Screen>
