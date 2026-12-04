import { describe, expect, it } from 'vitest';
import { WALKTHROUGH_STEPS } from '#lib/config/defaults.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import { KV_SCHEMAS, type WalkthroughState } from '#lib/db/schemas/kv.ts';
import { stepAfter, WalkthroughService } from '#lib/services/walkthrough-service.ts';

interface World {
	courses: Partial<Course>[];
	answered: boolean;
	stored?: WalkthroughState;
}

/** The service over in-memory fakes; the kv fake validates like KvRepo does. */
function setup(world: World) {
	let stored: WalkthroughState | undefined = world.stored;
	const service = new WalkthroughService({
		kv: {
			get: (async () => stored) as never,
			set: (async (_key: 'walkthrough', value: WalkthroughState) => {
				stored = KV_SCHEMAS.walkthrough.parse(value);
			}) as never
		},
		courses: { list: async () => world.courses as Course[] },
		events: {
			list: async () => (world.answered ? [{ type: 'review' } as StudyEvent] : [])
		}
	});
	return { service, stored: () => stored };
}

/** @see UX_FIX_PASS B2, B11; Decisions log "UX pass Q9", "UX pass 2a walkthrough" */
describe('WalkthroughService', () => {
	it('starts at step 1 of 4 with nothing done, and saves nothing yet', async () => {
		const { service, stored } = setup({ courses: [], answered: false });
		expect(await service.current('home')).toStrictEqual({ step: 1, total: WALKTHROUGH_STEPS });
		expect(stored()).toBeUndefined();
	});

	it('a course on the shelf completes step 1; opening a course completes step 2', async () => {
		const { service, stored } = setup({ courses: [{ name: 'Networks' }], answered: false });
		expect(await service.current('home')).toMatchObject({ step: 2 });
		expect(stored()).toStrictEqual({ step: 2, done: false, replay: false });
		expect(await service.current('course')).toMatchObject({ step: 3 });
		// Back on Home it stays on step 3: steps never go back.
		expect(await service.current('home')).toMatchObject({ step: 3 });
	});

	it('an exam date completes step 3 (and the steps before it)', async () => {
		const { service } = setup({ courses: [{ examDate: '2026-12-20' }], answered: false });
		expect(await service.current('home')).toMatchObject({ step: 4 });
	});

	it('a first answer finishes it: never shown again', async () => {
		const { service, stored } = setup({ courses: [{ name: 'Networks' }], answered: true });
		expect(await service.current('home')).toBeNull();
		expect(stored()).toMatchObject({ done: true });
		expect(await service.current('course')).toBeNull();
	});

	it('Next moves one step; Done on the last step finishes', async () => {
		const { service, stored } = setup({ courses: [], answered: false });
		for (let step = 2; step <= WALKTHROUGH_STEPS; step += 1) {
			await service.next();
			expect(await service.current('home')).toMatchObject({ step });
		}
		await service.next();
		expect(await service.current('home')).toBeNull();
		expect(stored()).toStrictEqual({ step: WALKTHROUGH_STEPS, done: true, replay: false });
	});

	it('Skip finishes it at any step', async () => {
		const { service } = setup({ courses: [], answered: false });
		await service.skip();
		expect(await service.current('home')).toBeNull();
		await service.next();
		expect(await service.current('home')).toBeNull();
	});

	it('a replay starts at step 1 and moves only with Next, whatever is done', async () => {
		const { service, stored } = setup({
			courses: [{ examDate: '2026-12-20' }],
			answered: true,
			stored: { step: WALKTHROUGH_STEPS, done: true, replay: false }
		});
		await service.replay();
		expect(await service.current('course')).toMatchObject({ step: 1 });
		await service.next();
		expect(await service.current('home')).toMatchObject({ step: 2 });
		await service.skip();
		expect(await service.current('home')).toBeNull();
		expect(stored()).toMatchObject({ done: true, replay: false });
	});

	it('stepAfter keeps the stored step when nothing later is done', () => {
		expect(stepAfter(3, [true, false, false, false])).toBe(3);
		expect(stepAfter(1, [false, false, false, false])).toBe(1);
		expect(stepAfter(1, [false, false, true, false])).toBe(4);
		expect(stepAfter(2, [true, true, true, true])).toBe(5);
	});
});
