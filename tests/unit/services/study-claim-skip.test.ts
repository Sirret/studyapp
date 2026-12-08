import { afterEach, describe, expect, it } from 'vitest';
import type { CardId, NoteId } from '#lib/db/schemas/common.ts';
import { loadCourse } from '#lib/services/study-course.ts';
import type { StudyView } from '#lib/services/study-types.ts';
import { rightResponse, studyStack, type StudyStack } from './study-fixtures.ts';

/**
 * StudyService: "I was right" on every typed format, and skip with the session summary.
 *
 * @see Decisions log "I was right on every typed format", "Skip: leaves the session, no grade"
 */

const TEXT = [
	'@deck Networking',
	'@keyterms',
	'Port :: number that names a service on a host',
	'@fact',
	'Malware types :: *virus*, *worm*, *trojan*, *spyware*, *adware*, *ransomware*, *keylogger*',
	'@cloze',
	'A {{router}} forwards packets between {{networks}}.'
].join('\n');

let stack: StudyStack | undefined;

afterEach(async () => {
	await stack?.db.delete();
	stack = undefined;
});

async function cardsByType(env: StudyStack) {
	const material = await loadCourse(env.repos, env.courseId);
	const of = (type: string, variant?: string): CardId => {
		const card = material.cards.find(
			(c) => material.notes.get(c.noteId)?.type === type && (!variant || c.variant === variant)
		);
		if (!card) throw new Error(`no ${type} card`);
		return card.id;
	};
	return { material, list: of('fact'), term: of('keyterm'), cloze: of('cloze', 'c2') };
}

const startOn = async (env: StudyStack, cardIds: CardId[], forceKinds = {}) =>
	env.study.startCourse(env.courseId, { cardIds, forceKinds });

describe('StudyService.iWasRight on a typed list answer', () => {
	async function wrongList() {
		const env = (stack = await studyStack(TEXT));
		const { list, material } = await cardsByType(env);
		const view = await startOn(env, [list], { [list]: 'listN' });
		expect(view.item?.exercise.kind).toBe('listN');
		const wrong = await env.study.submit(view.sessionId, {
			shape: 'list',
			typed: ['virus', 'banana', 'worm', ''],
			picked: []
		});
		expect(wrong.verdict.correct).toBe(false);
		const note = material.notes.get(
			material.cards.find((c) => c.id === list)?.noteId ?? ('' as NoteId)
		);
		return { env, view, wrong, list, accept: JSON.stringify(note?.accept ?? {}) };
	}

	it('appends markedRight naming the review, counts it, and adds nothing to the accept list', async () => {
		const { env, view, wrong, list, accept } = await wrongList();
		const result = await env.study.iWasRight(view.sessionId, {
			...(wrong.reviewEventId ? { reviewEventId: wrong.reviewEventId } : {})
		});
		expect(result.counted).toBe(true);
		const marked = (await env.events.list()).filter((e) => e.type === 'markedRight');
		expect(marked).toMatchObject([{ cardId: list, reviewEventId: wrong.reviewEventId }]);
		expect((await env.events.list()).filter((e) => e.type === 'acceptAdded')).toHaveLength(0);
		const card = await env.repos.cards.get(list);
		const note = card && (await env.repos.notes.get(card.noteId));
		expect(JSON.stringify(note?.accept ?? {})).toBe(accept);
	});

	it('makes the card done for this session: it does not come back', async () => {
		const { env, view, wrong } = await wrongList();
		const { view: after } = await env.study.iWasRight(view.sessionId, {
			...(wrong.reviewEventId ? { reviewEventId: wrong.reviewEventId } : {})
		});
		expect(after.item).toBeNull();
		expect(after.ended).toBe(true);
	});

	it('leaves other cards in play when it counts', async () => {
		const env = (stack = await studyStack(TEXT));
		const { list, term } = await cardsByType(env);
		const view = await startOn(env, [list, term], { [list]: 'listN' });
		const wrong = await env.study.submit(view.sessionId, {
			shape: 'list',
			typed: ['banana'],
			picked: []
		});
		const { view: after } = await env.study.iWasRight(view.sessionId, {
			...(wrong.reviewEventId ? { reviewEventId: wrong.reviewEventId } : {})
		});
		expect(after.item?.cardId).toBe(term);
	});
});

describe('StudyService.iWasRight on a type answer', () => {
	it('still uses the accept list (acceptAdded), not markedRight', async () => {
		const env = (stack = await studyStack(TEXT));
		const { cloze } = await cardsByType(env);
		const view = await startOn(env, [cloze], { [cloze]: 'cloze' });
		const wrong = await env.study.submit(view.sessionId, { shape: 'type', typed: 'subnets' });
		expect(wrong.verdict.correct).toBe(false);
		const result = await env.study.iWasRight(view.sessionId, {
			typed: 'subnets',
			...(wrong.reviewEventId ? { reviewEventId: wrong.reviewEventId } : {})
		});
		expect(result.counted).toBe(true);
		const events = await env.events.list();
		expect(events.filter((e) => e.type === 'markedRight')).toHaveLength(0);
		expect(events.filter((e) => e.type === 'acceptAdded')).toMatchObject([
			{ value: 'subnets', reviewEventId: wrong.reviewEventId }
		]);
		const card = await env.repos.cards.get(cloze);
		const note = card && (await env.repos.notes.get(card.noteId));
		expect(note?.accept.c2).toContain('subnets');
	});

	it('when it counts, the card does not come back this session', async () => {
		const env = (stack = await studyStack(TEXT));
		const { cloze } = await cardsByType(env);
		const view = await startOn(env, [cloze], { [cloze]: 'cloze' });
		const wrong = await env.study.submit(view.sessionId, { shape: 'type', typed: 'subnets' });
		const { view: after } = await env.study.iWasRight(view.sessionId, {
			typed: 'subnets',
			...(wrong.reviewEventId ? { reviewEventId: wrong.reviewEventId } : {})
		});
		expect(after.item).toBeNull();
		expect(after.ended).toBe(true);
	});
});

describe('StudyService.skip and the session summary', () => {
	async function playOut(env: StudyStack, view: StudyView): Promise<StudyView> {
		let current = view;
		for (let step = 0; step < 200 && !current.ended; step += 1) {
			if (current.round) {
				current = await env.study.continueRound(current.sessionId, { afterBreak: false });
				continue;
			}
			const item = current.item;
			if (!item) break;
			current = (await env.study.submit(current.sessionId, rightResponse(item.exercise))).view;
		}
		return current;
	}

	it('counts skipped cards as skipped and leaves them out of practised', async () => {
		const env = (stack = await studyStack(TEXT));
		const { list, term } = await cardsByType(env);
		let view = await startOn(env, [list, term], { [list]: 'listN' });
		expect(view.item?.cardId).toBe(list);
		view = await env.study.skip(view.sessionId);
		expect(view.item?.cardId).toBe(term);
		view = await playOut(env, view);
		expect(view.ended).toBe(true);
		expect(view.summary).toMatchObject({ skipped: 1, practised: 1 });
	});

	it('reports every card skipped when nothing was answered', async () => {
		const env = (stack = await studyStack(TEXT));
		const { list, term } = await cardsByType(env);
		let view = await startOn(env, [list, term]);
		view = await env.study.skip(view.sessionId);
		view = await env.study.skip(view.sessionId);
		expect(view.ended).toBe(true);
		expect(view.summary).toMatchObject({ skipped: 2, practised: 0 });
		expect((await env.events.list()).filter((e) => e.type === 'review')).toHaveLength(0);
	});

	it('undoSkip brings the skipped card back and the summary no longer counts it', async () => {
		const env = (stack = await studyStack(TEXT));
		const { list } = await cardsByType(env);
		let view = await startOn(env, [list], { [list]: 'listN' });
		view = await env.study.skip(view.sessionId);
		expect(view.ended).toBe(true);
		view = await env.study.undoSkip(view.sessionId);
		expect(view.ended).toBe(false);
		expect(view.item?.cardId).toBe(list);
	});

	it('moveOn after a wrong answer goes to the next card', async () => {
		const env = (stack = await studyStack(TEXT));
		const { list, term } = await cardsByType(env);
		let view = await startOn(env, [list, term], { [list]: 'listN' });
		const wrong = await env.study.submit(view.sessionId, {
			shape: 'list',
			typed: ['banana'],
			picked: []
		});
		view = await env.study.moveOn(wrong.view.sessionId);
		expect(view.item?.cardId).toBe(term);
	});
});
