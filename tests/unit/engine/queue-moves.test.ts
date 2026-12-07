import { describe, expect, it } from 'vitest';
import { CRITERION_FIRST } from '#lib/config/defaults.ts';
import type { SessionSnapshot } from '#lib/db/schemas/session.ts';
import { applyAnswer } from '#lib/engine/queue.ts';
import { claimRight, moveOn, skipCard } from '#lib/engine/queue-moves.ts';
import { isSessionComplete, startCleanup } from '#lib/engine/session.ts';
import { cardId, deepFreeze } from './fixtures.ts';
import { at, cardOf, makeSnapshot, qa } from './session-fixtures.ts';

const A = cardId(1);
const B = cardId(2);
const C = cardId(3);
const D = cardId(4);

const fresh = (): SessionSnapshot =>
	makeSnapshot(
		[A, B],
		{
			[A]: {
				phase: 'new',
				required: CRITERION_FIRST,
				count: 1,
				lastFull: true,
				attempt: 2,
				firstEver: true
			}
		},
		{ backlog: [C], round: { answers: 3 } }
	);

/** A is wrong and being cleared. */
const clearingState = (): SessionSnapshot => {
	const s = makeSnapshot([A, B], {}, { round: { answers: 1 } });
	return applyAnswer(s, qa(A, false)).result;
};

/** @see Decisions log "Skip: leaves the session, no grade, no FSRS change" */
describe('skipCard', () => {
	it('removes the head card from the queue', () => {
		expect(skipCard(fresh(), A).result.queue).toEqual([B]);
	});

	it('leaves the backlog as it was (the card is not in it)', () => {
		expect(skipCard(fresh(), A).result.backlog).toEqual([C]);
	});

	it('removes the card from the backlog too if it is listed there', () => {
		const s = makeSnapshot([A, B], {}, { backlog: [A, C] });
		expect(skipCard(s, A).result.backlog).toEqual([C]);
	});

	it('marks the session card done and skipped', () => {
		const card = cardOf(skipCard(fresh(), A).result, A);
		expect(card.done).toBe(true);
		expect(card.skipped).toBe(true);
	});

	it('leaves attempt, count, failed, required, lastFull, firstEver and phase unchanged', () => {
		const before = cardOf(fresh(), A);
		const after = cardOf(skipCard(fresh(), A).result, A);
		expect(after).toEqual({ ...before, done: true, skipped: true });
	});

	it('does not touch the round answers or cards', () => {
		const s = fresh();
		const out = skipCard(s, A).result;
		expect(out.round.answers).toBe(s.round.answers);
		expect(out.round.cards).toEqual(s.round.cards);
	});

	it('does not touch other cards', () => {
		const s = fresh();
		expect(cardOf(skipCard(s, A).result, B)).toEqual(cardOf(s, B));
	});

	it('works from clearing: clearing becomes null and the card keeps failed', () => {
		const out = skipCard(clearingState(), A).result;
		expect(out.clearing).toBeNull();
		expect(out.queue).toEqual([B]);
		const card = cardOf(out, A);
		expect(card).toMatchObject({ done: true, skipped: true, failed: true, attempt: 1 });
	});

	it('keeps clearing when it was another card', () => {
		const s = makeSnapshot([A, B], {}, { clearing: B });
		expect(skipCard(s, A).result.clearing).toBe(B);
	});

	it('throws for a card that is not the head', () => {
		expect(() => skipCard(fresh(), B)).toThrow();
	});

	it('throws once the round has ended', () => {
		const s = makeSnapshot([A], {}, { round: { ended: true } });
		expect(() => skipCard(s, A)).toThrow();
	});

	it('skipping the only card leaves an empty queue', () => {
		expect(skipCard(makeSnapshot([A]), A).result.queue).toEqual([]);
	});

	it('does not mutate its input and returns a trace', () => {
		const s = deepFreeze(fresh());
		const out = skipCard(s, A);
		expect(Array.isArray(out.trace)).toBe(true);
		expect(s.queue).toEqual([A, B]);
	});

	it('is deterministic', () => {
		expect(skipCard(fresh(), A)).toEqual(skipCard(fresh(), A));
	});
});

/** @see Decisions log "Wrong answer: Continue moves on" */
describe('moveOn', () => {
	it('moves the clearing head out of the queue, done and still failed', () => {
		const out = moveOn(clearingState(), A).result;
		expect(out.queue).toEqual([B]);
		expect(out.clearing).toBeNull();
		expect(cardOf(out, A)).toMatchObject({ done: true, failed: true });
		expect(cardOf(out, A).skipped).toBeFalsy();
	});

	it('leaves attempt, count and the round answers unchanged', () => {
		const s = clearingState();
		const out = moveOn(s, A).result;
		expect(cardOf(out, A).attempt).toBe(cardOf(s, A).attempt);
		expect(cardOf(out, A).count).toBe(cardOf(s, A).count);
		expect(out.round.answers).toBe(s.round.answers);
	});

	it('throws when the head is not being cleared', () => {
		expect(() => moveOn(fresh(), A)).toThrow();
	});

	it('throws for a card that is not the head', () => {
		expect(() => moveOn(clearingState(), B)).toThrow();
	});

	it('throws once the round has ended', () => {
		const s = { ...clearingState(), round: { ...clearingState().round, ended: true } };
		expect(() => moveOn(s, A)).toThrow();
	});
});

/** @see Decisions log "I was right on every typed format" */
describe('claimRight', () => {
	it('makes the clearing head done, not failed, and removes it from the queue', () => {
		const s = clearingState();
		const out = claimRight(s, A).result;
		expect(out.queue).toEqual([B]);
		expect(out.clearing).toBeNull();
		expect(cardOf(out, A)).toMatchObject({ done: true, failed: false });
		expect(cardOf(out, A).count).toBe(cardOf(s, A).count);
		expect(cardOf(out, A).attempt).toBe(cardOf(s, A).attempt);
		expect(out.round.answers).toBe(s.round.answers);
	});

	it('throws when the head is not being cleared or is another card', () => {
		expect(() => claimRight(fresh(), A)).toThrow();
		expect(() => claimRight(clearingState(), B)).toThrow();
	});
});

/** @see Decisions log "Skip" and "Wrong answer: Continue moves on" (cleanup) */
describe('cleanup after skip and moveOn', () => {
	it('never brings a skipped card back, even one that had failed', () => {
		const s = skipCard(clearingState(), A).result;
		const done = skipCard(s, B).result;
		const out = startCleanup(done, {}).result;
		expect(out.backlog).not.toContain(A);
		expect(out.backlog).toEqual([]);
	});

	it('brings a moved-on failed card back once in cleanup', () => {
		let s = moveOn(clearingState(), A).result;
		s = applyAnswer(s, qa(B, true)).result;
		expect(s.queue).toEqual([]);
		const out = startCleanup(s, {}).result;
		expect(out.cleanup).toBe(true);
		expect(out.backlog).toEqual([A]);
		expect(cardOf(out, A).done).toBe(false);
	});

	it('moving it on again in cleanup leaves it done: no loop', () => {
		let s = moveOn(clearingState(), A).result;
		s = applyAnswer(s, qa(B, true)).result;
		s = startCleanup(s, {}).result;
		// The backlog card is brought into the queue by the round logic; model that here.
		s = { ...s, queue: [at(s.backlog, 0)], backlog: [] };
		s = applyAnswer(s, qa(A, false)).result;
		s = moveOn(s, A).result;
		expect(cardOf(s, A).done).toBe(true);
		expect(isSessionComplete(s)).toBe(true);
		expect(startCleanup(s, {}).result.backlog).toEqual([]);
	});

	it('a claimed-right card is not brought back by cleanup', () => {
		let s = claimRight(clearingState(), A).result;
		s = applyAnswer(s, qa(B, true)).result;
		expect(startCleanup(s, {}).result.backlog).toEqual([]);
	});
});

/** @see Decisions log "Definition boxes" (QueueAnswer.final) */
describe('applyAnswer with final: true', () => {
	const needsMany = (): SessionSnapshot =>
		makeSnapshot([A, B, C, D], { [A]: { required: CRITERION_FIRST } });

	it('a correct final answer makes the card done and leaves the queue though the criterion is not met', () => {
		const out = applyAnswer(needsMany(), { ...qa(A, true, 'recognition'), final: true }).result;
		expect(out.queue).toEqual([B, C, D]);
		expect(cardOf(out, A).done).toBe(true);
	});

	it('a correct non-final answer in the same state is reinserted, not done', () => {
		const out = applyAnswer(needsMany(), qa(A, true, 'recognition')).result;
		expect(out.queue).toContain(A);
		expect(cardOf(out, A).done).toBe(false);
	});

	it('a wrong final answer behaves like any wrong answer (clearing)', () => {
		const out = applyAnswer(needsMany(), { ...qa(A, false, 'recognition'), final: true }).result;
		expect(out.clearing).toBe(A);
		expect(out.queue[0]).toBe(A);
		expect(cardOf(out, A)).toMatchObject({ failed: true, done: false });
	});
});
