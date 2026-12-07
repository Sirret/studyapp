/**
 * Display rules for the Learn screen (`/course/[id]/learn`): where a section sits in its topic,
 * the reader's outline column, the meta on a button that leads into a session, and which topic
 * comes next. Pure, so the route stays thin.
 *
 * @see SESSION_NOTES C; DESIGN §12 Reader, Question + look-back, Topic done
 */
import { LEARN_PAWS_MAX } from '#lib/config/defaults.ts';
import type { ChunkId, TopicId } from '#lib/db/schemas/common.ts';
import type { LearnScreen, LearnTopicView } from '#lib/services/learn-types.ts';
import type { RingState } from '#lib/ui/components/PawRing.svelte';
import { countOf } from '#lib/util/plural.ts';

type ReadScreen = Extract<LearnScreen, { step: 'read' }>;

/** The read screens of a flow, with their screen index. */
function reads(screens: readonly LearnScreen[]): { screen: ReadScreen; index: number }[] {
	return screens.flatMap((screen, index) => (screen.step === 'read' ? [{ screen, index }] : []));
}

/**
 * The Learn progress line (UX_FIX_PASS B7): which section the screen at `index` belongs to
 * (0-based; 0 before the first, `of` once past the last), the words ("Section 2 of 6", "All 6
 * sections read") and the paws: one per section, scaled down to at most `LEARN_PAWS_MAX`.
 */
export function sectionProgress(
	screens: readonly LearnScreen[],
	index: number
): { at: number; of: number; label: string; paws: number; pawAt: number } {
	const order: ChunkId[] = reads(screens).map((read) => read.screen.chunkId);
	const of = order.length;
	const screen = screens[index];
	const own = screen && 'chunkId' in screen ? order.indexOf(screen.chunkId) : -1;
	const past = screens.slice(0, index).filter((s) => s.step === 'read').length;
	const at = own >= 0 ? own : Math.min(past, of);
	const label =
		at < of ? `Section ${at + 1} of ${of}` : of === 1 ? 'Section read' : `All ${of} sections read`;
	const paws = Math.min(of, LEARN_PAWS_MAX);
	const pawAt = of === 0 ? 0 : Math.floor((at * paws) / of);
	return { at, of, label, paws, pawAt };
}

/** The line over the screen the Learn door landed on: "Continue: Networks, section 2" or "Review: Networks". */
export function continueLine(
	via: 'continue' | 'review',
	topicName: string,
	screens: readonly LearnScreen[],
	index: number
): string {
	if (via === 'review') return `Review: ${topicName}`;
	const { at, of } = sectionProgress(screens, index);
	return at < of ? `Continue: ${topicName}, section ${at + 1}` : `Continue: ${topicName}`;
}

/**
 * The reader's outline: every section of the topic, done before the one at `index`, current at
 * it, to do after. Untitled sections are named by position.
 */
export function readerOutline(
	screens: readonly LearnScreen[],
	index: number
): { title: string; state: RingState }[] {
	return reads(screens).map((read, i) => ({
		title: read.screen.title ?? `Section ${i + 1}`,
		state: read.index < index ? 'done' : read.index === index ? 'current' : 'todo'
	}));
}

/** The Courier meta on a button that starts this screen; none for screens that aren't sessions. */
export function stepMeta(screen: LearnScreen | undefined): string | undefined {
	switch (screen?.step) {
		case 'questions':
			return countOf(screen.cards, 'question');
		case 'figures':
			return countOf(screen.cards, 'question');
		case 'mixedQuiz':
			return countOf(screen.cards, 'question');
		case 'lookBack':
			return 'Look-back';
		case 'meetTerms':
			return countOf(screen.terms.length, 'term');
		case 'summary':
		case 'read':
		case 'added':
		case undefined:
			return undefined;
	}
}

/** What the button that leads into this screen says. */
export function stepLabel(screen: LearnScreen | undefined): string {
	switch (screen?.step) {
		case 'questions':
			return 'Quick questions';
		case 'lookBack':
			return 'One from earlier';
		case 'figures':
			return 'Pictures and diagrams';
		case 'mixedQuiz':
			return 'Mixed quiz';
		case 'meetTerms':
			return 'Next section';
		case 'read':
			return 'Read on';
		case 'added':
			return 'Check the added sections';
		case 'summary':
			return 'Wrap up';
		case undefined:
			return 'Finish the topic';
	}
}

/** The in-scope topic after `current` that still has unread sections, else the next one; null at the end. */
export function nextTopic(
	topics: readonly LearnTopicView[],
	current: TopicId
): LearnTopicView | null {
	const at = topics.findIndex((topic) => topic.id === current);
	const after = topics.slice(at + 1);
	return after.find((topic) => topic.read < topic.sections) ?? after[0] ?? null;
}
