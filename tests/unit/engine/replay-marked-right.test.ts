import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import { replay } from '#lib/engine/replay.ts';
import {
	arbShuffled,
	cardId,
	DEVICE_A,
	eventId,
	makeAcceptAdded,
	makeReview,
	NUM_RUNS,
	replayCards,
	SESSION,
	T1,
	T2
} from './fixtures.ts';

/**
 * Decisions log "I was right on every typed format" and "Skip": replay counts a review named by a
 * `markedRight` as correct, exactly like `acceptAdded{reviewEventId}`; a `skip` event changes
 * nothing. @see DATA_MODEL §3.6
 */

const RUNS = { numRuns: NUM_RUNS };
const CARD_A = cardId(1);
const CARD_B = cardId(2);
const REVIEW_ID = eventId(10);

type MarkedRight = Extract<StudyEvent, { type: 'markedRight' }>;
type Skip = Extract<StudyEvent, { type: 'skip' }>;

const markedRight = (overrides: Partial<MarkedRight> = {}): MarkedRight => ({
	id: eventId(30),
	ts: T2,
	deviceId: DEVICE_A,
	seq: 2,
	type: 'markedRight',
	cardId: CARD_A,
	reviewEventId: REVIEW_ID,
	...overrides
});

const skip = (overrides: Partial<Skip> = {}): Skip => ({
	id: eventId(31),
	ts: T2,
	deviceId: DEVICE_A,
	seq: 2,
	type: 'skip',
	cardId: CARD_A,
	sessionId: SESSION,
	mode: 'longterm',
	...overrides
});

const wrong = makeReview({ id: REVIEW_ID, ts: T1, seq: 1, cardId: CARD_A, correct: false });
const rightAnswer = { ...wrong, correct: true };

const replayed = (events: readonly StudyEvent[], ...cards: (typeof CARD_A)[]) =>
	replay(events, replayCards(...(cards.length > 0 ? cards : [CARD_A]))).result;

describe('replay: markedRight re-judges a review', () => {
	it('treats a wrong review as correct when a markedRight names it', () => {
		const events = [wrong, markedRight()];
		expect(replayed(events)[CARD_A]?.accuracy).toStrictEqual({ n: 1, correct: 1 });
	});

	it('gives exactly the caches the same review logged as correct would give', () => {
		expect(replayed([wrong, markedRight()])).toStrictEqual(replayed([rightAnswer]));
	});

	it('gives the same caches as an acceptAdded naming the review', () => {
		const accept = makeAcceptAdded({ id: eventId(20), ts: T2, seq: 2, reviewEventId: REVIEW_ID });
		expect(replayed([wrong, markedRight()])).toStrictEqual(replayed([wrong, accept]));
	});

	it('re-judges even when the markedRight sorts before the review', () => {
		expect(replayed([wrong, markedRight({ ts: T1 - 1 })])).toStrictEqual(replayed([rightAnswer]));
	});

	it('gives the same caches whatever order the events arrive in', () => {
		const later = makeReview({
			id: eventId(11),
			ts: T2 + 1,
			seq: 3,
			cardId: CARD_A,
			correct: true
		});
		const events = [wrong, markedRight(), later];
		const expected = replayed([rightAnswer, later]);
		fc.assert(
			fc.property(arbShuffled(events), (shuffled) => {
				expect(replayed(shuffled)).toStrictEqual(expected);
			}),
			RUNS
		);
	});

	it('changes nothing when reviewEventId names no event', () => {
		expect(replayed([wrong, markedRight({ reviewEventId: eventId(99) })])).toStrictEqual(
			replayed([wrong])
		);
	});

	it('re-judges only the review it names', () => {
		const second = makeReview({
			id: eventId(11),
			ts: T2 + 1,
			seq: 3,
			cardId: CARD_A,
			correct: false
		});
		const events = [wrong, second, markedRight({ ts: T2 + 2, seq: 4, reviewEventId: eventId(11) })];
		expect(replayed(events)[CARD_A]?.accuracy).toStrictEqual({ n: 2, correct: 1 });
	});

	it('leaves an already-correct review correct', () => {
		expect(replayed([rightAnswer, markedRight()])).toStrictEqual(replayed([rightAnswer]));
	});

	it('leaves other cards alone', () => {
		const onB = makeReview({ id: eventId(12), ts: T1, seq: 5, cardId: CARD_B, correct: false });
		const result = replayed([wrong, onB, markedRight()], CARD_A, CARD_B);
		expect(result[CARD_A]?.accuracy).toStrictEqual({ n: 1, correct: 1 });
		expect(result[CARD_B]?.accuracy).toStrictEqual({ n: 1, correct: 0 });
	});
});

describe('replay: skip changes nothing', () => {
	it('gives equal caches with and without a skip event', () => {
		const events = [wrong, skip()];
		expect(replayed(events)).toStrictEqual(replayed([wrong]));
	});

	it('gives equal caches for a card that only has a skip', () => {
		expect(replayed([skip()])).toStrictEqual(replayed([]));
	});

	it('does not move accuracy, even for a skip between two reviews', () => {
		const later = makeReview({
			id: eventId(11),
			ts: T2 + 5,
			seq: 4,
			cardId: CARD_A,
			correct: true
		});
		const mid = skip({ ts: T2, seq: 2 });
		expect(replayed([wrong, mid, later])).toStrictEqual(replayed([wrong, later]));
	});
});
