<script lang="ts">
	import { tick } from 'svelte';
	import type { ExamFormat } from '#lib/db/schemas/common.ts';
	import Banner from '#lib/ui/components/Banner.svelte';
	import { examSummary } from '#lib/ui/exam/exam-text.ts';
	import Row from '#lib/ui/layout/Row.svelte';
	import Stack from '#lib/ui/layout/Stack.svelte';
	import Button from '#lib/ui/primitives/Button.svelte';
	import Input from '#lib/ui/primitives/Input.svelte';
	import Segmented from '#lib/ui/primitives/Segmented.svelte';

	/**
	 * Exam prep's "Your exam" (DESIGN §10, §12): the exam date, time and format of a course, under
	 * the page's SectionHeading (no card of its own); saving re-plans the course. Once a date is
	 * saved the form collapses to "Exam: <date> · Change", with "Exam date saved" right after a save.
	 * @see BUILD_PLAN §6.6; docs/UX_FIX_PASS.md B9
	 */
	let {
		examDate,
		examTime,
		examFormat,
		onsave
	}: {
		examDate: string | null;
		examTime: string | null;
		examFormat: ExamFormat;
		onsave: (exam: {
			examDate: string | null;
			examTime: string | null;
			examFormat: ExamFormat;
		}) => Promise<void>;
	} = $props();

	// The form edits its own copy; the course's saved values seed it (again on "Change").
	// svelte-ignore state_referenced_locally
	let date = $state(examDate ?? '');
	// svelte-ignore state_referenced_locally
	let time = $state(examTime ?? '');
	// svelte-ignore state_referenced_locally
	let format = $state<ExamFormat>(examFormat);
	// svelte-ignore state_referenced_locally
	let editing = $state(examDate === null);
	let saving = $state(false);
	let notice = $state('');
	let summary: HTMLElement | undefined = $state();

	const formats = [
		{ value: 'recognition', label: 'Multiple choice' },
		{ value: 'mixed', label: 'Mixed' },
		{ value: 'recall', label: 'Written' }
	] as const;

	async function save(): Promise<void> {
		saving = true;
		try {
			await onsave({ examDate: date || null, examTime: time || null, examFormat: format });
		} finally {
			saving = false;
		}
		if (date === '') {
			notice = 'Saved. No exam date, so everything stays on long-term review.';
			return;
		}
		notice = 'Exam date saved';
		editing = false;
		// The Save button is gone: keep the keyboard focus on what replaced it.
		await tick();
		summary?.focus();
	}

	function change(): void {
		date = examDate ?? '';
		time = examTime ?? '';
		format = examFormat;
		notice = '';
		editing = true;
	}
</script>

<Stack gap="md">
	{#if notice}<Banner tone="success">{notice}</Banner>{/if}
	{#if !editing && examDate !== null}
		<div class="summary" tabindex="-1" bind:this={summary} data-exam-summary>
			<Row gap="sm">
				<span class="when">{examSummary(examDate, examTime)}</span>
				<span aria-hidden="true">·</span>
				<Button variant="ghost" onclick={change} data-exam-change>Change</Button>
			</Row>
		</div>
	{:else}
		<Input label="Exam date" type="date" bind:value={date} data-exam-date />
		<Input label="Start time (optional)" type="time" bind:value={time} />
		<Segmented
			label="Exam format"
			options={formats}
			value={format}
			onchange={(value) => (format = value)}
		/>
		<Row gap="sm">
			<Button variant="secondary" loading={saving} onclick={save} data-save-exam
				>Save exam date</Button
			>
			{#if examDate !== null}
				<Button variant="ghost" onclick={() => (editing = false)}>Cancel</Button>
			{/if}
		</Row>
	{/if}
</Stack>

<style>
	.summary {
		border-radius: var(--r-sm);
	}

	.when {
		color: var(--text-strong);
		font-family: var(--font-body);
		font-size: var(--type-body-size);
		font-weight: var(--type-strong-weight);
		line-height: var(--type-body-leading);
	}
</style>
