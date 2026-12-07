import type { PageLoad } from './$types';

function viaOf(value: string | null): 'continue' | 'review' | null {
	return value === 'continue' || value === 'review' ? value : null;
}

/**
 * Learn for a course: without `topic`, where the Learn door lands (`LearnService.continueAt`);
 * with it, that topic's flow at screen `step` (0 = the first; past the last = topic done). `via`
 * (`continue` | `review`) marks a screen the door landed on, which shows the "Continue: …" line.
 */
export const load: PageLoad = ({ params, url }) => ({
	courseId: params.courseId,
	topic: url.searchParams.get('topic'),
	step: Math.max(0, Number(url.searchParams.get('step') ?? 0) || 0),
	via: viaOf(url.searchParams.get('via'))
});
