import type { ExerciseSpec, ExerciseVerdict } from '#lib/services/study-types.ts';

/** The answer a feedback panel gets: none for a list, which shows "The answer" itself. */
export function revealOf(verdict: ExerciseVerdict): string[] {
	return verdict.list ? [] : verdict.reveal;
}

/**
 * The feedback title for a list answer below N ("3 of 4 needed"); otherwise none (the panel says
 * "Correct" or "Not quite").
 *
 * @see Decisions log "Long lists: name N of M; full list optional"
 */
export function headingOf(verdict: ExerciseVerdict): string | undefined {
	const { list } = verdict;
	if (!list || verdict.correct) return undefined;
	return `${list.named.length} of ${list.required} needed`;
}

/**
 * Whether a wrong answer to this exercise can be claimed with "I was right": every typed format
 * (typed answers, typed lists, definitions).
 *
 * @see Decisions log "I was right on every typed format"
 */
export function claimable(spec: ExerciseSpec): boolean {
	return (
		spec.shape === 'type' ||
		spec.shape === 'ideaUnit' ||
		(spec.shape === 'list' && spec.entry === 'type')
	);
}

/** The line under the feedback once "I was right" was used. */
export function claimLine(shape: ExerciseSpec['shape'], typed: string, counted: boolean): string {
	if (shape !== 'type') {
		return counted
			? "Marked right. It won't come back this session."
			: "This one couldn't be marked.";
	}
	return counted
		? `Added "${typed}" as accepted. It counts as right.`
		: `Added "${typed}", but it's another card's answer, so this one stays wrong.`;
}

/** Keys typed into a field must never skip: true for inputs, text areas, selects and editable text. */
export function isTypingTarget(target: EventTarget | null): boolean {
	const element = target as { tagName?: unknown; isContentEditable?: unknown } | null;
	if (!element || typeof element.tagName !== 'string') return false;
	if (element.isContentEditable === true) return true;
	return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName);
}
