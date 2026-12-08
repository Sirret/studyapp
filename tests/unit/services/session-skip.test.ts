import 'fake-indexeddb/auto';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardRepo } from '#lib/db/repos/content-repos.ts';
import { DeviceRepo } from '#lib/db/repos/device-repo.ts';
import { EventRepo } from '#lib/db/repos/event-repo.ts';
import { KvRepo } from '#lib/db/repos/kv-repo.ts';
import { SessionRepo } from '#lib/db/repos/session-repo.ts';
import { createDb } from '#lib/db/schema.ts';
import type { Card } from '#lib/db/schemas/card.ts';
import type { CourseId, NoteId } from '#lib/db/schemas/common.ts';
import { toPlanCard } from '#lib/engine/session.ts';
import { Logger } from '#lib/log/logger.ts';
import { kvReplayConfig, ReplayService } from '#lib/services/replay-service.ts';
import { SessionService, type AnswerInput } from '#lib/services/session-service.ts';

/**
 * Skip, undo skip, Continue (moveOn) and "I was right" (claimRight) through SessionService.
 *
 * @see Decisions log "Skip", "Wrong answer: Continue moves on", "I was right on every typed format"
 */

let db = createDb(`session-skip-${randomUUID()}`);
const now = Date.UTC(2026, 2, 10, 12);

afterEach(async () => {
	await db.delete();
});

function setup() {
	db = createDb(`session-skip-${randomUUID()}`);
	const clock = () => now;
	const device = new DeviceRepo(db, randomUUID);
	const cards = new CardRepo(db, {
		clock,
		newId: randomUUID,
		getDeviceId: () => device.getDeviceId()
	});
	const events = new EventRepo(db, { clock, newId: randomUUID, device });
	const kv = new KvRepo(db);
	const logger = new Logger({ sink: { append: async () => {} }, clock });
	const replayConfig = kvReplayConfig(kv, () => 0);
	const replay = new ReplayService(events, cards, logger, replayConfig);
	const service = new SessionService({
		sessions: new SessionRepo(db),
		events,
		cards,
		replay,
		replayConfig,
		clock,
		newId: randomUUID,
		logger
	});
	return { service, cards, events, replay };
}

async function makeCards(repo: CardRepo, n: number): Promise<Card[]> {
	const courseId = randomUUID() as CourseId;
	const made: Card[] = [];
	for (let i = 0; i < n; i += 1) {
		made.push(
			await repo.create({
				noteId: randomUUID() as NoteId,
				courseId,
				variant: 'c0',
				path: ['cloze'],
				suspended: false
			})
		);
	}
	return made;
}

const right: AnswerInput = { kind: 'cloze', correct: true, responseMs: 5, credited: true };
const wrong: AnswerInput = { ...right, correct: false };
type Setup = ReturnType<typeof setup>;

/** A cram session where every card needs one counting correct. */
async function start(env: Setup, n: number) {
	const made = await makeCards(env.cards, n);
	const plan = made.map((card) => ({
		...toPlanCard(card, 'cloze', [], { mode: 'cram', relearningSessionsAhead: 0 }),
		required: 1
	}));
	const view = await env.service.start({
		mode: 'cram',
		courseIds: [],
		plannedMinutes: 10,
		cards: plan,
		confusionEvents: []
	});
	const first = view.item?.cardId;
	if (!first) throw new Error('no current card');
	return { made, view, first };
}

const eventsOfType = async (env: Setup, type: string) =>
	(await env.events.list()).filter((event) => event.type === type);

describe('SessionService.skip', () => {
	it('appends exactly one skip event with cardId, sessionId and mode, and no review', async () => {
		const env = setup();
		const { view, first } = await start(env, 3);
		await env.service.skip(view.session.id);
		const skips = await eventsOfType(env, 'skip');
		expect(skips).toHaveLength(1);
		expect(skips[0]).toMatchObject({
			type: 'skip',
			cardId: first,
			sessionId: view.session.id,
			mode: 'cram'
		});
		expect(await eventsOfType(env, 'review')).toHaveLength(0);
	});

	it('does not replay anything', async () => {
		const env = setup();
		const { view } = await start(env, 3);
		const spy = vi.spyOn(env.replay, 'rebuildCards');
		await env.service.skip(view.session.id);
		expect(spy).not.toHaveBeenCalled();
	});

	it('leaves the stored card (fsrs, due, status, pathStep) unchanged', async () => {
		const env = setup();
		const { view, first } = await start(env, 3);
		const before = await env.cards.get(first);
		await env.service.skip(view.session.id);
		const after = await env.cards.get(first);
		expect(after?.fsrs).toEqual(before?.fsrs);
		expect(after?.due).toEqual(before?.due);
		expect(after?.status).toBe(before?.status);
		expect(after?.pathStep).toBe(before?.pathStep);
		expect(after?.accuracy).toEqual(before?.accuracy);
	});

	it('moves to the next card', async () => {
		const env = setup();
		const { view, first } = await start(env, 3);
		const next = await env.service.skip(view.session.id);
		expect(next.item?.cardId).toBeDefined();
		expect(next.item?.cardId).not.toBe(first);
		expect(next.session.snapshot.cards[first]).toMatchObject({ done: true, skipped: true });
	});

	it('works on a card being cleared after a wrong answer', async () => {
		const env = setup();
		const { view, first } = await start(env, 2);
		await env.service.answer(view.session.id, wrong);
		const next = await env.service.skip(view.session.id);
		expect(next.item?.cardId).not.toBe(first);
		expect(next.session.snapshot.clearing).toBeNull();
		expect(await eventsOfType(env, 'skip')).toHaveLength(1);
	});

	it('skipping the last card ends the session', async () => {
		const env = setup();
		const { view } = await start(env, 1);
		const next = await env.service.skip(view.session.id);
		expect(next.item).toBeNull();
		expect(next.session.endedAt).toBe(now);
	});

	it('a skipped card is not brought back in cleanup', async () => {
		const env = setup();
		const { view, first } = await start(env, 2);
		await env.service.answer(view.session.id, wrong);
		await env.service.skip(view.session.id);
		const done = await env.service.answer(view.session.id, right);
		expect(done.item).toBeNull();
		expect(done.session.endedAt).toBeDefined();
		expect(done.session.snapshot.backlog).not.toContain(first);
	});
});

describe('SessionService.undoSkip', () => {
	it('right after a skip restores the card as current', async () => {
		const env = setup();
		const { view, first } = await start(env, 3);
		await env.service.skip(view.session.id);
		const undone = await env.service.undoSkip(view.session.id);
		expect(undone.item?.cardId).toBe(first);
		expect(undone.session.snapshot.cards[first]?.skipped).toBeFalsy();
		expect(undone.session.snapshot).toEqual(view.session.snapshot);
	});

	it('un-ends a session that the skip ended', async () => {
		const env = setup();
		const { view, first } = await start(env, 1);
		const ended = await env.service.skip(view.session.id);
		expect(ended.session.endedAt).toBeDefined();
		const undone = await env.service.undoSkip(view.session.id);
		expect(undone.session.endedAt).toBeUndefined();
		expect(undone.item?.cardId).toBe(first);
	});

	it('keeps the skip event (append-only)', async () => {
		const env = setup();
		const { view } = await start(env, 3);
		await env.service.skip(view.session.id);
		await env.service.undoSkip(view.session.id);
		expect(await eventsOfType(env, 'skip')).toHaveLength(1);
	});

	it('does nothing after another answer', async () => {
		const env = setup();
		const { view } = await start(env, 3);
		await env.service.skip(view.session.id);
		const answered = await env.service.answer(view.session.id, right);
		const undone = await env.service.undoSkip(view.session.id);
		expect(undone.session.snapshot).toEqual(answered.session.snapshot);
		expect(undone.item?.cardId).toBe(answered.item?.cardId);
	});

	it('does nothing when no skip happened', async () => {
		const env = setup();
		const { view } = await start(env, 2);
		const undone = await env.service.undoSkip(view.session.id);
		expect(undone.session.snapshot).toEqual(view.session.snapshot);
	});
});

describe('SessionService.moveOn', () => {
	it('moves to the next card and the failed card returns once in cleanup', async () => {
		const env = setup();
		const { view, first } = await start(env, 2);
		const cleared = await env.service.answer(view.session.id, wrong);
		expect(cleared.item?.cardId).toBe(first);
		const moved = await env.service.moveOn(view.session.id);
		expect(moved.item?.cardId).not.toBe(first);
		expect(moved.session.snapshot.clearing).toBeNull();

		let next = await env.service.answer(view.session.id, right);
		expect(next.item).toBeNull();
		next = await env.service.continueRound(view.session.id, { afterBreak: false });
		expect(next.session.phase).toBe('cleanup');
		expect(next.item?.cardId).toBe(first);
	});

	it('moving the card on again in cleanup ends the session (no loop)', async () => {
		const env = setup();
		const { view, first } = await start(env, 2);
		await env.service.answer(view.session.id, wrong);
		await env.service.moveOn(view.session.id);
		await env.service.answer(view.session.id, right);
		await env.service.continueRound(view.session.id, { afterBreak: false });
		const again = await env.service.answer(view.session.id, wrong);
		expect(again.item?.cardId).toBe(first);
		const ended = await env.service.moveOn(view.session.id);
		expect(ended.item).toBeNull();
		expect(ended.session.endedAt).toBeDefined();
	});

	it('writes no event', async () => {
		const env = setup();
		const { view } = await start(env, 2);
		await env.service.answer(view.session.id, wrong);
		const count = (await env.events.list()).length;
		await env.service.moveOn(view.session.id);
		expect((await env.events.list()).length).toBe(count);
	});
});

describe('SessionService.claimRight', () => {
	it('after a wrong answer, the card does not come back this session', async () => {
		const env = setup();
		const { view, first } = await start(env, 2);
		await env.service.answer(view.session.id, wrong);
		const claimed = await env.service.claimRight(view.session.id);
		expect(claimed.item?.cardId).not.toBe(first);
		expect(claimed.session.snapshot.cards[first]).toMatchObject({ done: true, failed: false });

		const done = await env.service.answer(view.session.id, right);
		expect(done.item).toBeNull();
		expect(done.session.endedAt).toBeDefined();
		expect(done.session.snapshot.backlog).not.toContain(first);
	});
});
