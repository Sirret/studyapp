import type { TopicId } from '#lib/db/schemas/common.ts';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import type { LearnCard } from '#lib/engine/learn-flow.ts';
import { isReview } from './study-answer.ts';
import type { LearnScreen, LearnTopicView } from './learn-types.ts';

/**
 * Where the Learn door lands (`LearnService.continueAt`): the topic and screen to continue, the
 * topic to review once everything is read, or the "Change topic" Sheet when that is unclear.
 *
 * @see UX_FIX_PASS B7; Decisions log "UX pass Q14", "UX pass 2d-2 Learn"
 */
export type LearnContinue =
	| { kind: 'continue'; topicId: TopicId; step: number }
	| { kind: 'review'; topicId: TopicId; step: number }
	| { kind: 'pick' };

/** The first topic (in the given course order) with a section not read yet. */
export function unreadTopic(topics: readonly LearnTopicView[]): LearnTopicView | null {
	return topics.find((topic) => topic.read < topic.sections) ?? null;
}

/**
 * The screen to open in a topic being continued: its start (the summary) when none of its sections
 * is read, else the first screen of its first unread section (Meet the terms or the reading).
 */
export function resumeStep(topic: LearnTopicView, screens: readonly LearnScreen[]): number {
	if (topic.read === 0) return 0;
	const section = topic.outline.find((s) => !s.read);
	if (!section) return 0;
	const at = screens.findIndex((screen) => 'chunkId' in screen && screen.chunkId === section.id);
	return Math.max(at, 0);
}

/**
 * The topic with the lowest share of correct first-attempt Learn answers (mode `acquisition`)
 * among `topics`; null when no topic has an answer or two share the lowest share.
 */
export function weakestTopic(
	topics: readonly LearnTopicView[],
	cards: readonly LearnCard[],
	events: readonly StudyEvent[]
): TopicId | null {
	const topicOf = new Map(cards.map((card) => [card.id, card.topicId]));
	const tally = new Map<TopicId, { right: number; all: number }>();
	for (const event of events.filter(isReview)) {
		const topicId = topicOf.get(event.cardId);
		if (event.mode !== 'acquisition' || !event.firstAttempt || topicId === undefined) continue;
		const counts = tally.get(topicId) ?? { right: 0, all: 0 };
		tally.set(topicId, { right: counts.right + (event.correct ? 1 : 0), all: counts.all + 1 });
	}
	const shares = topics.flatMap((topic) => {
		const counts = tally.get(topic.id);
		return counts ? [{ id: topic.id, share: counts.right / counts.all }] : [];
	});
	const lowest = Math.min(...shares.map((s) => s.share));
	const weakest = shares.filter((s) => s.share === lowest);
	return weakest.length === 1 ? (weakest[0]?.id ?? null) : null;
}

/** The screen a review opens: the topic's Mixed quiz, else its start. */
export function reviewStep(screens: readonly LearnScreen[]): number {
	return Math.max(
		screens.findIndex((screen) => screen.step === 'mixedQuiz'),
		0
	);
}
