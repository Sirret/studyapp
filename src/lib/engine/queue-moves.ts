import type { CardId } from '#lib/db/schemas/common.ts';
import type { SessionCard, SessionSnapshot } from '#lib/db/schemas/session.ts';
import type { Traced } from './trace.ts';

type Move = 'skip' | 'moveOn' | 'claimRight';

/** The head card's state; throws unless `cardId` is the head (and, when asked, being cleared). */
function headCard(state: SessionSnapshot, cardId: CardId, clearingOnly: boolean): SessionCard {
	if (state.round.ended) throw new Error('The round has ended');
	if (state.queue[0] !== cardId) throw new Error(`Card ${cardId} is not the current card`);
	if (clearingOnly && state.clearing !== cardId) {
		throw new Error(`Card ${cardId} is not being cleared`);
	}
	const card = state.cards[cardId];
	if (!card) throw new Error(`Session has no state for card ${cardId}`);
	return card;
}

/** The card leaves the queue and backlog with `changes`; `clearing` is cleared if it was it. */
function leave(
	state: SessionSnapshot,
	cardId: CardId,
	changes: Partial<SessionCard>,
	move: Move
): Traced<SessionSnapshot> {
	const card = state.cards[cardId] as SessionCard;
	const result: SessionSnapshot = {
		...state,
		queue: state.queue.filter((id) => id !== cardId),
		backlog: state.backlog.filter((id) => id !== cardId),
		clearing: state.clearing === cardId ? null : state.clearing,
		cards: { ...state.cards, [cardId]: { ...card, ...changes, done: true } }
	};
	return { result, trace: [{ rule: 'queue.move', move, cardId }] };
}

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
	headCard(state, cardId, false);
	return leave(state, cardId, { skipped: true }, 'skip');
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
	headCard(state, cardId, true);
	return leave(state, cardId, {}, 'moveOn');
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
	headCard(state, cardId, true);
	return leave(state, cardId, { failed: false }, 'claimRight');
}
