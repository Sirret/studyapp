import type { TopicId } from '#lib/db/schemas/common.ts';
import type { Course, CourseMap, ImportGoal, Topic } from '#lib/db/schemas/course.ts';
import type { ImportPlan, PlannedTopic } from '#lib/import/build.ts';
import { sharesLecture } from '#lib/import/lectures.ts';
import { resumePrompt } from '#lib/import/prompt-v2.ts';
import type { Result } from '#lib/util/result.ts';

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
export function topicMatches(existing: readonly Topic[], planned: PlannedTopic): Topic[] {
	const inOrder = [...existing].sort((a, b) => a.order - b.order);
	const byKey = planned.key ? inOrder.find((topic) => topic.key === planned.key) : undefined;
	if (byKey) return [byKey];
	const byLecture =
		planned.from.length > 0
			? inOrder.filter((topic) => sharesLecture(topic.from ?? [], planned.from))
			: [];
	if (byLecture.length > 0) return byLecture;
	return inOrder.filter((topic) => topic.name === planned.name).slice(0, 1);
}

/**
 * The preselected choice: no match → a new topic; one match → update it; several → none
 * (the student must pick, and commit refuses until they do).
 *
 * @see Decisions log "UX pass Q7"
 */
export function defaultChoice(matches: readonly Topic[]): TopicChoice | undefined {
	const [only] = matches;
	if (!only) return { kind: 'new' };
	return matches.length === 1 ? { kind: 'update', topicId: only.id } : undefined;
}

/**
 * Where each imported topic goes: the student's choice, else `defaultChoice`. Refuses (with the
 * sentence to show) when a topic with several matches has no choice, or a choice names a topic
 * outside its matches, so commit writes nothing.
 *
 * @see Decisions log "UX pass Q7", "UX pass 2e import"
 */
export function resolveChoices(
	existing: readonly Topic[],
	planned: readonly PlannedTopic[],
	choices: ReadonlyMap<string, TopicChoice>
): Result<Map<string, TopicChoice>, string> {
	const resolved = new Map<string, TopicChoice>();
	for (const topic of planned) {
		const matches = topicMatches(existing, topic);
		const choice = choices.get(topic.name) ?? defaultChoice(matches);
		if (!choice) return { ok: false, error: `Choose where “${topic.name}” goes.` };
		if (choice.kind === 'update' && !matches.some((match) => match.id === choice.topicId))
			return { ok: false, error: `“${topic.name}” can't update that topic; choose again.` };
		resolved.set(topic.name, choice);
	}
	return { ok: true, value: resolved };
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
