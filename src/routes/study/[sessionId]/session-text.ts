import { resolve } from '$app/paths';
import type { Mode } from '#lib/db/schemas/common.ts';

/**
 * The session summary's "what next" line for a session's mode.
 *
 * @see DESIGN §7.3 (session summary)
 */
export function nextLineFor(mode: Mode | undefined): string {
	if (mode === 'acquisition') return "Tomorrow's retest is where it counts.";
	if (mode === 'onenight') return 'Sleep is part of the plan: the morning check is the real test.';
	return "Come back tomorrow for the retest — that's when it sticks.";
}

/**
 * The Learn screen a Learn step's questions came from, for the back arrow in the Learn header.
 *
 * @see UX_FIX_PASS B7 ("the question screen keeps the Learn header")
 */
export function learnHref(courseId: string, at: { topic: string; step: number }): string {
	const page = resolve('/course/[courseId]/learn', { courseId });
	return `${page}?topic=${encodeURIComponent(at.topic)}&step=${at.step}`;
}

/**
 * The e2e hook (dev and test builds only): the exercise on screen and a counter that moves with
 * every new view, read by the e2e specs as `__snowpackExercise` and `__snowpackStep`.
 */
export function exposeForTests(exercise: unknown, step: number): void {
	const hook = window as unknown as Record<string, unknown>;
	hook.__snowpackExercise = exercise;
	hook.__snowpackStep = step;
}
