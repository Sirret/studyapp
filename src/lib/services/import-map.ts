import type { TopicId } from '#lib/db/schemas/common.ts';
import type { Course, CourseMap, ImportGoal, Topic } from '#lib/db/schemas/course.ts';
import type { ImportPlan, PlannedTopic } from '#lib/import/build.ts';
import { sharesLecture } from '#lib/import/lectures.ts';
import { resumePrompt } from '#lib/import/prompt-v2.ts';

/**
 * Import v2 on the service side: which existing topic an imported one updates, the map's
 * "N of M imported" checklist, the course map to store, and the resume prompt.
 *
 * @see docs/PROMPTS.md §1, §5, §6, §7 and Decisions log (Import v2: re-import by lectures)
 */

/** One map topic in the preview checklist. */
export interface ChecklistItem {
	key: string;
	title: string;
	/** In this paste or already in the course. */
	imported: boolean;
	/** Imported, but its reply stopped inside it. */
	partial: boolean;
}

/**
 * The existing topic an imported one updates: same key (a key reopens its own topic, even when
 * another topic shares a lecture), then shared lecture, then same name.
 *
 * @see Decisions log "Import v2: topics by key", "UX pass Part E"
 */
export function matchTopic(existing: readonly Topic[], planned: PlannedTopic): Topic | undefined {
	return (
		(planned.key ? existing.find((topic) => topic.key === planned.key) : undefined) ??
		(planned.from.length > 0
			? existing.find((topic) => sharesLecture(topic.from ?? [], planned.from))
			: undefined) ??
		existing.find((topic) => topic.name === planned.name)
	);
}

/**
 * Where an imported topic goes on re-import: into an existing topic, or a new topic of its own.
 *
 * @see Decisions log "UX pass Q7", "UX pass 2e import"
 */
export type TopicChoice = { kind: 'update'; topicId: TopicId } | { kind: 'new' };

/**
 * Every existing topic an imported one could update, in course order: the topic with the same key
 * alone (a key reopens its own topic); else every topic sharing a lecture (`sharesLecture`, by
 * value); else the topic with the same name; else none.
 *
 * @see Decisions log "UX pass Q7", "UX pass Q8", "Import v2: topics by key"
 */
export function topicMatches(_existing: readonly Topic[], _planned: PlannedTopic): Topic[] {
	throw new Error('not implemented');
}

/**
 * The preselected choice: no match → a new topic; one match → update it; several → none
 * (the student must pick, and commit refuses until they do).
 *
 * @see Decisions log "UX pass Q7"
 */
export function defaultChoice(_matches: readonly Topic[]): TopicChoice | undefined {
	throw new Error('not implemented');
}

/** The map's topics, ticked when this paste or the course already has them. */
export function mapChecklist(
	map: Pick<CourseMap, 'topics'> | null | undefined,
	plan: ImportPlan,
	existing: readonly Topic[]
): ChecklistItem[] {
	return (map?.topics ?? []).map(({ key, title }) => {
		const planned = plan.topics.find((topic) => topic.key === key);
		const stored = existing.find((topic) => topic.key === key);
		return {
			key,
			title,
			imported: planned !== undefined || stored !== undefined,
			partial: planned ? planned.partial === true : stored?.partial === true
		};
	});
}

/** The course map after this import: the paste's map, else the stored one, with the resume point. */
export function nextCourseMap(
	course: Course,
	plan: ImportPlan,
	goal?: ImportGoal
): CourseMap | undefined {
	const base: Omit<CourseMap, 'next' | 'goal'> | undefined = plan.map
		? {
				bigpicture: plan.map.bigpicture,
				habit: plan.map.habit,
				topics: plan.map.topics,
				links: plan.map.links,
				missing: plan.map.missing,
				...(plan.map.cheat ? { cheat: plan.map.cheat } : {})
			}
		: course.map;
	if (!base) return undefined;
	const keptGoal = goal ?? course.map?.goal;
	return {
		...base,
		...(plan.status !== 'complete' && plan.resume ? { next: plan.resume } : {}),
		...(keptGoal ? { goal: keptGoal } : {})
	};
}

/** The resume prompt when map topics are still missing or the reply stopped; else null. */
export function resumeFor(
	map: CourseMap | undefined,
	checklist: readonly ChecklistItem[],
	plan: ImportPlan
): string | null {
	const missing = checklist.find((item) => !item.imported || item.partial);
	if (!map || (!missing && plan.status === 'complete')) return null;
	const next = plan.resume ?? (missing ? { topicKey: missing.key } : undefined);
	if (!next) return null;
	const done = checklist.filter((item) => item.imported && !item.partial).map((item) => item.key);
	return resumePrompt({ map, done, next, goal: map.goal ?? 'learn' });
}
