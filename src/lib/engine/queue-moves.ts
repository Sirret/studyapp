import type { CardId } from '#lib/db/schemas/common.ts';
import type { SessionSnapshot } from '#lib/db/schemas/session.ts';
import type { Traced } from './trace.ts';

/**
 * Skip: the current card (`queue[0]`, also while it is `clearing` after a wrong answer) leaves the
 * session unanswered. It leaves the queue and the backlog; its session card gets `done: true` and
 * `skipped: true`, everything else on it unchanged (`attempt`, `count`, `failed`, `required`,
 * `lastFull`, `firstEver`, `phase`); `clearing` becomes null if it was this card; the round's
 * `answers` and `cards` are unchanged. Cleanup never brings a skipped card back (`startCleanup`).
 * Throws if `cardId` isn't the current card or the round has ended (a bug in the caller).
 *
 * @see Decisions log "Skip: leaves the session, no grade, no FSRS change"
 */
export function skipCard(state: SessionSnapshot, cardId: CardId): Traced<SessionSnapshot> {
	void state;
	void cardId;
	throw new Error('not implemented');
}

/**
 * "Continue" after a wrong answer: the card being cleared (`clearing`, at the head) leaves the
 * round's queue with `done: true` (still `failed`), and `clearing` becomes null; nothing else on
 * the card changes and the round's `answers` are unchanged. Cleanup brings a failed card back once;
 * once cleanup has run, the card is simply done for this session. Throws if `cardId` isn't the
 * card being cleared at the head, or the round has ended.
 *
 * @see Decisions log "Wrong answer: Continue moves on"
 */
export function moveOn(state: SessionSnapshot, cardId: CardId): Traced<SessionSnapshot> {
	void state;
	void cardId;
	throw new Error('not implemented');
}

/**
 * "I was right" that counts: the card being cleared (`clearing`, at the head) is done for this
 * session: it leaves the queue with `done: true` and `failed: false`, and `clearing` becomes null,
 * so neither the round nor cleanup asks it again. Count, attempt and the round's `answers` are
 * unchanged. Throws if `cardId` isn't the card being cleared at the head, or the round has ended.
 *
 * @see Decisions log "I was right on every typed format"
 */
export function claimRight(state: SessionSnapshot, cardId: CardId): Traced<SessionSnapshot> {
	void state;
	void cardId;
	throw new Error('not implemented');
}
