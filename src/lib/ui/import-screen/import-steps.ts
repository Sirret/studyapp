/**
 * The import screen's steps (UX_FIX_PASS B6): one decision per screen, Back at every step, nothing
 * lost going back. Pure rules only; the route keeps the state and renders the step.
 *
 * @see docs/UX_FIX_PASS.md B6, Part D; Decisions log "UX pass 2e import", "UX pass 2e-4 import steps"
 */
import type { CourseId, TopicId } from '#lib/db/schemas/common.ts';
import type {
	ImportPreview,
	LabelsToPlace,
	TopicChoice,
	TopicPreview
} from '#lib/services/import-service.ts';
import { matchesTitle } from '../shelf/shelf-view.ts';

/** The step names the Stepper shows, in order. */
export const IMPORT_STEPS = [
	'Course',
	'Get the prompt',
	'Paste the reply',
	'Check',
	'Done'
] as const;

/** 0-based index into `IMPORT_STEPS`. */
export type ImportStepIndex = 0 | 1 | 2 | 3 | 4;

export const STEP = { course: 0, prompt: 1, paste: 2, check: 3, done: 4 } as const;

/** What the screen holds, as far as the step rules care. */
export interface ImportStepState {
	/** A course is picked, or "New course" with a name typed. */
	courseReady: boolean;
	/** The paste box has text. */
	hasText: boolean;
	/** A checked import is waiting to be added. */
	hasPreview: boolean;
	/** The last import was added and nothing new has started. */
	added: boolean;
}

/**
 * The step an earlier-step link (Stepper, Back) opens: "Check" with nothing checked opens
 * "Paste the reply" instead, and "Done" only shows right after an import.
 */
export function backTarget(index: ImportStepIndex, state: ImportStepState): ImportStepIndex {
	if (index === STEP.done && !state.added) return state.hasPreview ? STEP.check : STEP.paste;
	if (index === STEP.check && !state.hasPreview) return STEP.paste;
	return index;
}

/** Whether the step's main button (Next, Check, Add) can be used. */
export function canContinue(step: ImportStepIndex, state: ImportStepState): boolean {
	switch (step) {
		case STEP.course:
			return state.courseReady;
		case STEP.prompt:
			return true;
		case STEP.paste:
			return state.courseReady && state.hasText;
		case STEP.check:
			return state.hasPreview;
		case STEP.done:
			return false;
	}
}

/** One radio of a topic's "where does it go" choice; `value` is `new` or the topic ID. */
export interface ChoiceOption {
	value: string;
	label: string;
}

/** The radio value meaning "Keep as a new topic". */
export const NEW_TOPIC = 'new';

/**
 * The radios for an imported topic that matches existing ones: "Update <topic>" for each match
 * (course order), then "Keep as a new topic". None for a topic with no match.
 *
 * @see Decisions log "UX pass Q7"
 */
export function choiceOptions(topic: Pick<TopicPreview, 'matches'>): ChoiceOption[] {
	if (topic.matches.length === 0) return [];
	return [
		...topic.matches.map((match) => ({ value: match.id as string, label: `Update ${match.name}` })),
		{ value: NEW_TOPIC, label: 'Keep as a new topic' }
	];
}

/** The radio value for a choice; '' when nothing is picked. */
export function choiceValue(choice: TopicChoice | undefined): string {
	if (!choice) return '';
	return choice.kind === 'new' ? NEW_TOPIC : choice.topicId;
}

/** The choice a radio value stands for. */
export function choiceFrom(value: string): TopicChoice {
	return value === NEW_TOPIC ? { kind: 'new' } : { kind: 'update', topicId: value as TopicId };
}

/**
 * The choice that applies to a topic: the student's pick, else the preselected one (exactly one
 * match → update it; no match → new); several matches and no pick → undefined.
 */
export function choiceFor(
	topic: Pick<TopicPreview, 'name' | 'matches'>,
	choices: ReadonlyMap<string, TopicChoice>
): TopicChoice | undefined {
	const picked = choices.get(topic.name);
	if (picked) return picked;
	const [only] = topic.matches;
	if (!only) return { kind: 'new' };
	return topic.matches.length === 1 ? { kind: 'update', topicId: only.id } : undefined;
}

/** Topics that still need a pick; "Add to course" waits until this is empty. */
export function topicsToChoose(
	topics: readonly Pick<TopicPreview, 'name' | 'matches'>[],
	choices: ReadonlyMap<string, TopicChoice>
): string[] {
	return topics.filter((topic) => !choiceFor(topic, choices)).map((topic) => topic.name);
}

/**
 * What the Done step offers: a reply that ended with @end → Start studying and Import more; one
 * that stopped early or was cut → Paste the next reply (and the resume prompt when there is one).
 */
export function doneKind(status: ImportPreview['status']): 'ended' | 'stopped' {
	return status === 'complete' ? 'ended' : 'stopped';
}

/** What the Done step shows about the import just added (the props of `ImportDone`). */
export interface DoneInfo {
	courseId: CourseId;
	/** Some cards were flagged (unsure, or starred-word gaps): link to "Check the unsure cards". */
	flagged: boolean;
	toPlace: LabelsToPlace[];
	/** The reply ended with @end (`doneKind`). */
	ended: boolean;
	resumePrompt: string | null;
}

/** A course the picker can show. */
export interface PickableCourse {
	id: string;
	name: string;
}

/**
 * The courses the Course step lists: in the order given (recent first), filtered by the search
 * text like the Shelf's search (`matchesTitle`). The picked course always stays listed.
 */
export function filterCourses<T extends PickableCourse>(
	courses: readonly T[],
	search: string,
	picked: string
): T[] {
	return courses.filter((course) => course.id === picked || matchesTitle(course.name, search));
}
