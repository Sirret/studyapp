import { afterEach, describe, expect, it } from 'vitest';
import type { Card } from '#lib/db/schemas/card.ts';
import type { CardId, ChunkId, SessionId, TopicId } from '#lib/db/schemas/common.ts';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import type { LearnCard } from '#lib/engine/learn-flow.ts';
import { weakestTopic } from '#lib/services/learn-continue.ts';
import { LearnService } from '#lib/services/learn-service.ts';
import type { LearnTopicView } from '#lib/services/learn-types.ts';
import { LEARN_COURSE_TEXT, outline } from './learn-fixtures.ts';
import { studyStack, type StudyStack } from './study-fixtures.ts';

let env: StudyStack | undefined;
afterEach(async () => {
	await env?.db.delete();
	env = undefined;
});

async function setup() {
	env = await studyStack(LEARN_COURSE_TEXT);
	const learn = new LearnService({
		repos: env.repos,
		events: env.events,
		kv: env.kv,
		study: env.study,
		logger: env.logger
	});
	const { topics, sections } = await outline(env);
	const [sec, net] = topics;
	if (!sec || !net) throw new Error('fixture');
	return { env, learn, sec, net, sections };
}

/** A first-attempt Learn answer to `card`; any answer marks its section read. */
async function answer(stack: StudyStack, card: Card, correct = true): Promise<void> {
	await stack.events.append({
		type: 'review',
		cardId: card.id,
		sessionId: crypto.randomUUID() as SessionId,
		mode: 'acquisition',
		kind: 'mc',
		weight: 'recognition',
		firstAttempt: true,
		correct,
		responseMs: 1000,
		credited: false
	});
}

/** The cards of the given sections. */
async function cardsIn(stack: StudyStack, chunkIds: (ChunkId | undefined)[]): Promise<Card[]> {
	const notes = await stack.repos.notes.list();
	const wanted = new Set(
		notes.filter((n) => chunkIds.includes(n.chunkId ?? undefined)).map((n) => n.id)
	);
	return (await stack.repos.cards.listByCourse(stack.courseId)).filter((c) => wanted.has(c.noteId));
}

/** @see UX_FIX_PASS B7; Decisions log "UX pass Q14", "UX pass 2d-2 Learn" */
describe('LearnService.continueAt', () => {
	it('a fresh course continues at the first topic, from its start', async () => {
		const { env, learn, sec } = await setup();
		expect(await learn.continueAt(env.courseId)).toStrictEqual({
			kind: 'continue',
			topicId: sec.id,
			step: 0
		});
	});

	it('with a section read, continues at the first screen of the first unread section', async () => {
		const { env, learn, sec, sections } = await setup();
		for (const card of await cardsIn(env, [sections.get('Crypto')?.id])) await answer(env, card);
		const screens = (await learn.flow(env.courseId, sec.id))?.screens ?? [];
		const access = sections.get('Access')?.id;
		const first = screens.findIndex((s) => 'chunkId' in s && s.chunkId === access);
		expect(screens[first]?.step).toBe('meetTerms');
		expect(await learn.continueAt(env.courseId)).toStrictEqual({
			kind: 'continue',
			topicId: sec.id,
			step: first
		});
	});

	it('a read topic moves on to the next topic with something unread', async () => {
		const { env, learn, net, sections } = await setup();
		const read = [sections.get('Crypto')?.id, sections.get('Access')?.id];
		for (const card of await cardsIn(env, read)) await answer(env, card);
		expect(await learn.continueAt(env.courseId)).toStrictEqual({
			kind: 'continue',
			topicId: net.id,
			step: 0
		});
	});

	it('everything read: reviews the topic with the lowest share right, at its Mixed quiz', async () => {
		const { env, learn, net, sections } = await setup();
		const all = [...sections.values()].map((chunk) => chunk.id);
		const cards = await cardsIn(env, all);
		const layers = new Set((await cardsIn(env, [sections.get('Layers')?.id])).map((c) => c.id));
		for (const card of cards) await answer(env, card, !layers.has(card.id));
		const screens = (await learn.flow(env.courseId, net.id))?.screens ?? [];
		const quiz = screens.findIndex((s) => s.step === 'mixedQuiz');
		expect(quiz).toBeGreaterThan(0);
		expect(await learn.continueAt(env.courseId)).toStrictEqual({
			kind: 'review',
			topicId: net.id,
			step: quiz
		});
	});

	it('everything read with every topic equally right: unclear, so the Sheet', async () => {
		const { env, learn, sections } = await setup();
		const all = [...sections.values()].map((chunk) => chunk.id);
		for (const card of await cardsIn(env, all)) await answer(env, card);
		expect(await learn.continueAt(env.courseId)).toStrictEqual({ kind: 'pick' });
	});
});

const topic = (id: string): LearnTopicView => ({
	id: id as TopicId,
	name: id,
	sections: 1,
	cards: 2,
	read: 1,
	outline: []
});

const card = (id: string, topicId: string): LearnCard => ({
	id: id as CardId,
	noteId: `n-${id}` as LearnCard['noteId'],
	topicId: topicId as TopicId,
	chunkId: null,
	kind: 'mc',
	lastCorrect: null,
	lastSeenAt: null
});

const review = (
	cardId: string,
	correct: boolean,
	extra: { mode?: 'acquisition' | 'practice'; firstAttempt?: boolean } = {}
): StudyEvent =>
	({
		type: 'review',
		cardId,
		mode: extra.mode ?? 'acquisition',
		firstAttempt: extra.firstAttempt ?? true,
		correct
	}) as unknown as StudyEvent;

describe('weakestTopic', () => {
	const topics = [topic('a'), topic('b')];
	const cards = [card('a1', 'a'), card('a2', 'a'), card('b1', 'b'), card('b2', 'b')];

	it('compares shares, not counts: one wrong of two beats two right of three', () => {
		const events = [
			review('a1', true),
			review('a2', false),
			review('b1', true),
			review('b2', true),
			review('b2', false)
		];
		expect(weakestTopic(topics, cards, events)).toBe('a');
	});

	it('counts only first-attempt Learn answers', () => {
		const events = [
			review('a1', true),
			review('b1', true),
			review('b1', false, { firstAttempt: false }),
			review('a2', false, { mode: 'practice' })
		];
		expect(weakestTopic(topics, cards, events)).toBeNull();
	});

	it('no answers, or a tie for the lowest, is unclear', () => {
		expect(weakestTopic(topics, cards, [])).toBeNull();
		expect(weakestTopic(topics, cards, [review('a1', false), review('b1', false)])).toBeNull();
	});

	it('ignores answers to cards outside the given topics', () => {
		const events = [review('a1', true), review('b1', true), review('x1', false)];
		expect(weakestTopic([topic('a')], cards, events)).toBe('a');
	});
});
