import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CARD_PATHS_VERSION } from '#lib/config/defaults.ts';
import { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { Card } from '#lib/db/schemas/card.ts';
import type { ExerciseKind, SessionId } from '#lib/db/schemas/common.ts';
import { currentKind } from '#lib/engine/exercise-kinds.ts';
import { Logger } from '#lib/log/logger.ts';
import { refreshCardPaths } from '#lib/services/path-refresh.ts';
import { ReplayService } from '#lib/services/replay-service.ts';
import { setupCardEnv, type CardEnv } from './card-list-fixtures.ts';

/**
 * Long lists drop `listAll` from their path (CARD_PATHS_VERSION 1 to 2): stored list cards are
 * re-pathed once, keeping IDs; a card that had reached the `listAll` step shows `listN`.
 *
 * @see Decisions log "Long lists: name N of M; full list optional"
 */

const REPLY = [
	'@deck Malware',
	'@fact',
	'Malware types :: *virus*, *worm*, *trojan*, *spyware*, *adware*, *ransomware*, *keylogger*'
].join('\n');

const OLD_LIST_PATH: ExerciseKind[] = ['listPick', 'listNot', 'listN', 'listAll'];
const NEW_LIST_PATH: ExerciseKind[] = ['listPick', 'listNot', 'listN'];

describe('refreshCardPaths: long list cards', () => {
	let env: CardEnv;
	let kv: KvRepo;
	let replay: ReplayService;

	beforeEach(async () => {
		env = await setupCardEnv();
		kv = new KvRepo(env.db);
		const logger = new Logger({ sink: { append: async () => {} }, clock: () => 5_000 });
		replay = new ReplayService(env.events, env.store.cards, logger);
		await env.importText(REPLY);
		// Stored before this change: version 1 and the four-step list path.
		await kv.set('cardPathsVersion', 1);
		for (const card of await env.store.cards.listByCourse(env.courseId)) {
			await env.store.cards.update(card.id, { path: [...OLD_LIST_PATH] });
		}
	});

	afterEach(async () => {
		await env.db.delete();
	});

	const run = () =>
		refreshCardPaths({
			kv,
			store: env.store,
			replay,
			logger: new Logger({ sink: { append: async () => {} }, clock: () => 5_000 })
		});
	const listCard = async (): Promise<Card> => {
		const [card] = await env.store.cards.listByCourse(env.courseId);
		if (!card) throw new Error('no card');
		return card;
	};
	const review = async (card: Card, kind: ExerciseKind) =>
		env.events.append({
			type: 'review',
			cardId: card.id,
			sessionId: randomUUID() as SessionId,
			mode: 'longterm',
			kind,
			weight: 'full',
			firstAttempt: true,
			correct: true,
			responseMs: 900,
			credited: true
		});

	it('drops listAll from a stored 7-item list card and keeps its id', async () => {
		const before = await listCard();
		expect(await run()).toBe(1);
		const after = await listCard();
		expect(after.id).toBe(before.id);
		expect(after.path).toEqual(NEW_LIST_PATH);
	});

	it('shows listN, not listAll, for a card that had reached the listAll step', async () => {
		const before = await listCard();
		for (const kind of ['listPick', 'listNot', 'listN'] as const) await review(before, kind);
		await replay.rebuildAll();
		expect((await listCard()).pathStep).toBe(3);

		await run();
		const after = await listCard();
		expect(after.path).toEqual(NEW_LIST_PATH);
		expect(currentKind(after.path, after.pathStep, after.accuracy)).toBe('listN');
	});

	it('stores version 2 and runs once', async () => {
		await run();
		expect(CARD_PATHS_VERSION).toBe(2);
		expect(await kv.get('cardPathsVersion')).toBe(2);
		const card = await listCard();
		await env.store.cards.update(card.id, { path: [...OLD_LIST_PATH] });
		expect(await run()).toBe(0);
		expect((await listCard()).path).toEqual(OLD_LIST_PATH);
	});
});
