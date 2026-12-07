import type { CardRepo } from '#lib/db/repos/content-repos.ts';
import type { EventRepo } from '#lib/db/repos/event-repo.ts';
import type { CardId, EventId, SessionId } from '#lib/db/schemas/common.ts';
import type { SessionSnapshot } from '#lib/db/schemas/session.ts';
import { isReview } from './study-answer.ts';

/** Whether the card counts as learned (exam-ready or secure), for the stamp sound. */
export async function isReady(cards: Pick<CardRepo, 'get'>, cardId: CardId): Promise<boolean> {
	const status = (await cards.get(cardId))?.status;
	return status === 'exam-ready' || status === 'secure';
}

/**
 * The session summary: cards practised (every card of the session but the skipped ones), how many
 * of those now count as learned, and how many were skipped.
 *
 * @see DESIGN §7.3 (session summary); Decisions log "Skip: leaves the session, no grade, no FSRS change"
 */
export async function sessionSummary(
	cards: Pick<CardRepo, 'get'>,
	snapshot: SessionSnapshot
): Promise<{ practised: number; ready: number; skipped: number }> {
	const entries = Object.entries(snapshot.cards) as [CardId, SessionSnapshot['cards'][CardId]][];
	const practised = entries.filter(([, card]) => card?.skipped !== true).map(([id]) => id);
	const ready = await Promise.all(practised.map((cardId) => isReady(cards, cardId)));
	return {
		practised: practised.length,
		ready: ready.filter(Boolean).length,
		skipped: entries.length - practised.length
	};
}

/** The card's latest review in the session, for "I was right". */
export async function lastReviewId(
	events: Pick<EventRepo, 'listBySession'>,
	id: SessionId,
	cardId: CardId
): Promise<EventId | undefined> {
	const own = (await events.listBySession(id)).filter(
		(event) => isReview(event) && event.cardId === cardId
	);
	return own.sort((a, b) => b.seq - a.seq)[0]?.id;
}
