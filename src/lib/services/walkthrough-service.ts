import { WALKTHROUGH_STEPS } from '#lib/config/defaults.ts';
import type { EventRepo } from '#lib/db/repos/event-repo.ts';
import type { KvRepo } from '#lib/db/repos/kv-repo.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import type { WalkthroughState } from '#lib/db/schemas/kv.ts';

/** Where the walkthrough card shows: Home, or a course page (opening one is step 2). */
export type WalkthroughPlace = 'home' | 'course';

/** The step to show, 1-based, out of `total`. */
export interface WalkthroughView {
	step: number;
	total: number;
}

/**
 * What the student has already done, one fact per step: 1 has a course (imported or the sample),
 * 2 opened a course to pick what to study, 3 set an exam date, 4 answered a first card.
 */
export type WalkthroughFacts = readonly [boolean, boolean, boolean, boolean];

export interface WalkthroughServiceDeps {
	kv: Pick<KvRepo, 'get' | 'set'>;
	courses: { list(): Promise<Course[]> };
	events: Pick<EventRepo, 'list'>;
}

const FIRST_RUN: WalkthroughState = { step: 1, done: false, replay: false };

/**
 * The step a first run is on: past every step the student has already done. A later step done
 * counts the earlier ones as done too (an exam date means a course was opened). Past the last
 * step (`> total`) means finished.
 */
export function stepAfter(stored: number, facts: WalkthroughFacts): number {
	const highestDone = facts.lastIndexOf(true) + 1;
	return Math.max(stored, highestDone + 1);
}

/**
 * The first-run walkthrough (UX_FIX_PASS B2, B11): four steps (import or sample, pick what to
 * study, set an exam date, first session), shown once on Home and the course page, one at a time
 * with Next and Skip, never blocking. A step also completes when the student does it. Settings can
 * replay it; a replay ignores what the student has done and moves only with Next and Skip.
 *
 * @see Decisions log "UX pass Q9", "UX pass 2a walkthrough"
 * @see DATA_MODEL §5 `walkthrough`
 */
export class WalkthroughService {
	constructor(private readonly deps: WalkthroughServiceDeps) {}

	/**
	 * The step to show at `place`, or null once finished or skipped. On a first run it first moves
	 * past the steps already done, and saves that.
	 */
	async current(place: WalkthroughPlace): Promise<WalkthroughView | null> {
		const state = await this.state();
		if (state.done) return null;
		if (state.replay) return { step: state.step, total: WALKTHROUGH_STEPS };
		const step = stepAfter(state.step, await this.facts(place));
		if (step > WALKTHROUGH_STEPS) {
			await this.finish();
			return null;
		}
		if (step !== state.step) await this.deps.kv.set('walkthrough', { ...state, step });
		return { step, total: WALKTHROUGH_STEPS };
	}

	/** Next: the following step, or finished after the last. */
	async next(): Promise<void> {
		const state = await this.state();
		if (state.done) return;
		if (state.step >= WALKTHROUGH_STEPS) await this.finish();
		else await this.deps.kv.set('walkthrough', { ...state, step: state.step + 1 });
	}

	/** Skip: finished, not shown again until a replay. */
	async skip(): Promise<void> {
		await this.finish();
	}

	/** Settings' "Replay the walkthrough": from step 1, moved only by Next and Skip. */
	async replay(): Promise<void> {
		await this.deps.kv.set('walkthrough', { step: 1, done: false, replay: true });
	}

	private async state(): Promise<WalkthroughState> {
		return (await this.deps.kv.get('walkthrough')) ?? FIRST_RUN;
	}

	private async finish(): Promise<void> {
		await this.deps.kv.set('walkthrough', { step: WALKTHROUGH_STEPS, done: true, replay: false });
	}

	private async facts(place: WalkthroughPlace): Promise<WalkthroughFacts> {
		const courses = await this.deps.courses.list();
		const answered = (await this.deps.events.list()).some((event) => event.type === 'review');
		return [
			courses.length > 0,
			place === 'course',
			courses.some((course) => course.examDate !== undefined),
			answered
		];
	}
}
