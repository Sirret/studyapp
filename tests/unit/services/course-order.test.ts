import { describe, expect, it } from 'vitest';
import type { CourseId } from '#lib/db/schemas/common.ts';
import type { Course } from '#lib/db/schemas/course.ts';
import {
	byName,
	moveInOrder,
	myOrder,
	nearestExam,
	recentFirst
} from '#lib/services/course-order.ts';

/** A Shelf course: an id, a name and an optional exam date (`YYYY-MM-DD`). */
const shelf = (id: string, name: string, examDate?: string) => ({
	id: id as CourseId,
	name,
	examDate: examDate as Course['examDate']
});

/** The fixed "today" for nearestExam tests (the student's local date). */
const TODAY = '2026-12-05';

/** The import picker lists courses most recently used first (Decisions "UX fix: import course picker"). */
const course = (id: string, name: string, updatedAt: number) => ({
	id: id as CourseId,
	name,
	updatedAt
});

describe('recentFirst', () => {
	it('orders by the later of the last change and the last session, newest first', () => {
		const courses = [course('a', 'Alpha', 100), course('b', 'Beta', 50), course('c', 'Gamma', 10)];
		const sessions = new Map<CourseId, number>([['c' as CourseId, 500]]);
		expect(recentFirst(courses, sessions).map((c) => c.name)).toEqual(['Gamma', 'Alpha', 'Beta']);
	});

	it('breaks ties by name and does not change the input', () => {
		const courses = [course('b', 'Beta', 7), course('a', 'Alpha', 7)];
		const copy = structuredClone(courses);
		expect(recentFirst(courses, new Map()).map((c) => c.name)).toEqual(['Alpha', 'Beta']);
		expect(courses).toEqual(copy);
	});
});

describe('nearestExam (the Shelf default sort)', () => {
	it('puts upcoming exams first, soonest first', () => {
		const courses = [
			shelf('a', 'Alpha', '2026-12-20'),
			shelf('b', 'Beta', '2026-12-10'),
			shelf('c', 'Gamma', '2027-01-15')
		];
		expect(nearestExam(courses, TODAY).map((c) => c.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
	});

	it('counts an exam today as upcoming, before later exams', () => {
		const courses = [shelf('a', 'Later', '2026-12-06'), shelf('b', 'Today', TODAY)];
		expect(nearestExam(courses, TODAY).map((c) => c.name)).toEqual(['Today', 'Later']);
	});

	it('puts past exams after the upcoming ones, most recent first', () => {
		const courses = [
			shelf('a', 'Old', '2026-10-01'),
			shelf('b', 'Recent', '2026-11-20'),
			shelf('c', 'Upcoming', '2026-12-30')
		];
		expect(nearestExam(courses, TODAY).map((c) => c.name)).toEqual(['Upcoming', 'Recent', 'Old']);
	});

	it('puts courses with no exam date last, after the past exams', () => {
		const courses = [
			shelf('a', 'NoExam'),
			shelf('b', 'Past', '2026-11-01'),
			shelf('c', 'Upcoming', '2026-12-31')
		];
		expect(nearestExam(courses, TODAY).map((c) => c.name)).toEqual(['Upcoming', 'Past', 'NoExam']);
	});

	it('breaks ties by name with compareText (so "B" sorts before "a")', () => {
		const courses = [
			shelf('a', 'alpha', '2026-12-20'),
			shelf('b', 'Beta', '2026-12-20'),
			shelf('c', 'Zed'),
			shelf('d', 'Amber')
		];
		expect(nearestExam(courses, TODAY).map((c) => c.name)).toEqual([
			'Beta',
			'alpha',
			'Amber',
			'Zed'
		]);
	});

	it('returns an empty list for no courses', () => {
		expect(nearestExam([], TODAY)).toEqual([]);
	});

	it('does not change the input', () => {
		const courses = [shelf('a', 'Alpha'), shelf('b', 'Beta', '2026-12-10')];
		const copy = structuredClone(courses);
		nearestExam(courses, TODAY);
		expect(courses).toEqual(copy);
	});
});

describe('byName (A–Z)', () => {
	it('sorts by compareText, so an uppercase letter comes before a lowercase one', () => {
		const courses = [shelf('a', 'alpha'), shelf('b', 'Beta'), shelf('c', 'Gamma')];
		expect(byName(courses).map((c) => c.name)).toEqual(['Beta', 'Gamma', 'alpha']);
	});

	it('breaks equal names by id, so the order is stable', () => {
		const courses = [shelf('zz', 'Same'), shelf('aa', 'Same')];
		expect(byName(courses).map((c) => c.id)).toEqual(['aa', 'zz']);
	});

	it('does not change the input', () => {
		const courses = [shelf('b', 'Beta'), shelf('a', 'Alpha')];
		const copy = structuredClone(courses);
		byName(courses);
		expect(courses).toEqual(copy);
	});
});

describe('myOrder', () => {
	it('lists the courses in the stored order first', () => {
		const courses = [shelf('a', 'Alpha'), shelf('b', 'Beta'), shelf('c', 'Gamma')];
		const order = ['c', 'a', 'b'] as CourseId[];
		expect(myOrder(courses, order).map((c) => c.id)).toEqual(['c', 'a', 'b']);
	});

	it('skips ids in the order that are no longer on the shelf', () => {
		const courses = [shelf('a', 'Alpha'), shelf('b', 'Beta')];
		const order = ['ghost', 'b', 'a'] as CourseId[];
		expect(myOrder(courses, order).map((c) => c.id)).toEqual(['b', 'a']);
	});

	it('appends courses missing from the order, A–Z', () => {
		const courses = [
			shelf('a', 'Alpha'),
			shelf('b', 'beta'),
			shelf('c', 'Gamma'),
			shelf('d', 'Delta')
		];
		const order = ['c'] as CourseId[];
		expect(myOrder(courses, order).map((c) => c.name)).toEqual(['Gamma', 'Alpha', 'Delta', 'beta']);
	});

	it('with no stored order, lists every course A–Z', () => {
		const courses = [shelf('b', 'Beta'), shelf('a', 'Alpha')];
		expect(myOrder(courses, []).map((c) => c.name)).toEqual(['Alpha', 'Beta']);
	});

	it('does not change the input', () => {
		const courses = [shelf('b', 'Beta'), shelf('a', 'Alpha')];
		const copy = structuredClone(courses);
		myOrder(courses, ['a'] as CourseId[]);
		expect(courses).toEqual(copy);
	});
});

describe('moveInOrder', () => {
	const ids = (...names: string[]) => names.map((n) => n as CourseId);

	it('moves a course up by one place', () => {
		expect(moveInOrder(ids('a', 'b', 'c'), 'b' as CourseId, 'up')).toEqual(ids('b', 'a', 'c'));
	});

	it('moves a course down by one place', () => {
		expect(moveInOrder(ids('a', 'b', 'c'), 'b' as CourseId, 'down')).toEqual(ids('a', 'c', 'b'));
	});

	it('moves a course to the top and keeps the others in order', () => {
		expect(moveInOrder(ids('a', 'b', 'c', 'd'), 'c' as CourseId, 'top')).toEqual(
			ids('c', 'a', 'b', 'd')
		);
	});

	it('up on the first course, top on the first course, and down on the last change nothing', () => {
		const order = ids('a', 'b', 'c');
		expect(moveInOrder(order, 'a' as CourseId, 'up')).toEqual(order);
		expect(moveInOrder(order, 'a' as CourseId, 'top')).toEqual(order);
		expect(moveInOrder(order, 'c' as CourseId, 'down')).toEqual(order);
	});

	it('an id not in the order changes nothing', () => {
		const order = ids('a', 'b');
		expect(moveInOrder(order, 'zz' as CourseId, 'up')).toEqual(order);
		expect(moveInOrder(order, 'zz' as CourseId, 'top')).toEqual(order);
	});

	it('a single-course order stays the same in every direction', () => {
		const order = ids('a');
		expect(moveInOrder(order, 'a' as CourseId, 'up')).toEqual(order);
		expect(moveInOrder(order, 'a' as CourseId, 'down')).toEqual(order);
		expect(moveInOrder(order, 'a' as CourseId, 'top')).toEqual(order);
	});

	it('returns a new array and never changes the input', () => {
		const order = ids('a', 'b', 'c');
		const copy = [...order];
		const results = [
			moveInOrder(order, 'b' as CourseId, 'up'),
			moveInOrder(order, 'a' as CourseId, 'up'),
			moveInOrder(order, 'b' as CourseId, 'down'),
			moveInOrder(order, 'c' as CourseId, 'top')
		];
		expect(order).toEqual(copy);
		for (const result of results) expect(result).not.toBe(order);
	});
});
