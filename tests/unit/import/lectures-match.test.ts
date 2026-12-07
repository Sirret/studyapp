import { describe, expect, it } from 'vitest';
import { LECTURE_NUMBER_MAX } from '#lib/config/defaults.ts';
import type { Topic } from '#lib/db/schemas/course.ts';
import type { PlannedTopic } from '#lib/import/build.ts';
import { lectureNumber, normalizeFrom, sharesLecture } from '#lib/import/lectures.ts';
import { defaultChoice, topicMatches } from '#lib/services/import-map.ts';

const roman = (n: number): string => {
	const table: [number, string][] = [
		[50, 'L'],
		[40, 'XL'],
		[10, 'X'],
		[9, 'IX'],
		[5, 'V'],
		[4, 'IV'],
		[1, 'I']
	];
	let rest = n;
	let out = '';
	for (const [value, text] of table) {
		while (rest >= value) {
			out += text;
			rest -= value;
		}
	}
	return out;
};

/** @see Decisions log "UX pass Q8", "UX pass 2e import" */
describe('lectureNumber', () => {
	it('reads "Lecture 1", "Lecture I", "I" and "1" as the same number, in any case', () => {
		for (const name of ['Lecture 1', 'Lecture I', 'lecture i', 'LECTURE I', 'I', 'i', '1']) {
			expect(lectureNumber(name)).toBe(1);
		}
	});

	it('reads Arabic and canonical Roman numerals by value', () => {
		expect(lectureNumber('Lecture IV')).toBe(4);
		expect(lectureNumber('Lecture 4')).toBe(4);
		expect(lectureNumber('Lecture IX')).toBe(9);
		expect(lectureNumber('Lecture XIV')).toBe(14);
		expect(lectureNumber('lecture xlix')).toBe(49);
	});

	it('accepts every number from 1 to LECTURE_NUMBER_MAX, in both scripts', () => {
		for (let n = 1; n <= LECTURE_NUMBER_MAX; n += 1) {
			expect(lectureNumber(`Lecture ${n}`)).toBe(n);
			expect(lectureNumber(`Lecture ${roman(n)}`)).toBe(n);
		}
	});

	it('rejects 0 and numbers above LECTURE_NUMBER_MAX', () => {
		expect(lectureNumber('Lecture 0')).toBeNull();
		expect(lectureNumber('0')).toBeNull();
		expect(lectureNumber(`Lecture ${LECTURE_NUMBER_MAX + 1}`)).toBeNull();
		expect(lectureNumber(`Lecture ${roman(LECTURE_NUMBER_MAX)}I`)).toBeNull();
		expect(lectureNumber('Lecture 100')).toBeNull();
	});

	it('rejects malformed numerals, "L1" and plain names', () => {
		for (const name of [
			'Lecture IIII',
			'IIII',
			'L1',
			'Lecture VX',
			'Introduction',
			'TCP basics',
			''
		]) {
			expect(lectureNumber(name)).toBeNull();
		}
	});
});

describe('sharesLecture by value', () => {
	it('matches "Lecture 1" with "Lecture I", "lecture i" and bare "1"/"I"', () => {
		expect(sharesLecture(['Lecture 1'], ['Lecture I'])).toBe(true);
		expect(sharesLecture(['Lecture 1'], ['lecture i'])).toBe(true);
		expect(sharesLecture(['1'], ['Lecture I'])).toBe(true);
		expect(sharesLecture(['I'], ['Lecture 1'])).toBe(true);
		expect(sharesLecture(['Lecture 4'], ['Lecture IV'])).toBe(true);
	});

	it('does not match different numbers', () => {
		expect(sharesLecture(['Lecture 2'], ['Lecture I'])).toBe(false);
		expect(sharesLecture(['Lecture 11'], ['Lecture I'])).toBe(false);
	});

	it('finds a shared lecture among several on each side', () => {
		expect(sharesLecture(['Lecture 1', 'Lecture 3'], ['Lecture II', 'Lecture III'])).toBe(true);
		expect(sharesLecture(['Lecture 1', 'Lecture 3'], ['Lecture II', 'Lecture IV'])).toBe(false);
	});

	it('compares non-numbers as normalised text, without case', () => {
		expect(sharesLecture(['Intro to TCP'], ['intro to tcp'])).toBe(true);
		expect(sharesLecture(['Lecture IIII'], ['lecture iiii'])).toBe(true);
		expect(
			sharesLecture([`Lecture ${LECTURE_NUMBER_MAX + 1}`], [`lecture ${LECTURE_NUMBER_MAX + 1}`])
		).toBe(true);
		expect(sharesLecture(['Intro to TCP'], ['Intro to UDP'])).toBe(false);
	});

	it('does not treat a non-number as a number', () => {
		expect(sharesLecture(['Lecture IIII'], ['Lecture 4'])).toBe(false);
		expect(sharesLecture(['L1'], ['Lecture 1'])).toBe(false);
		expect(sharesLecture(['Lecture 0'], ['Lecture 0'])).toBe(true); // same text
	});

	it('shares nothing when either side is empty', () => {
		expect(sharesLecture([], ['Lecture 1'])).toBe(false);
		expect(sharesLecture(['Lecture 1'], [])).toBe(false);
	});
});

describe('normalizeFrom leaves stored lecture values unchanged', () => {
	it('keeps "Lecture 1" and "Lecture I" as written (no conversion between scripts)', () => {
		expect(normalizeFrom('Lecture 1')).toEqual(['Lecture 1']);
		expect(normalizeFrom('Lecture I')).toEqual(['Lecture I']);
		expect(normalizeFrom('Lecture 1, Lecture I')).toEqual(['Lecture 1', 'Lecture I']);
	});
});

function topic(name: string, order: number, extra: Partial<Topic> = {}): Topic {
	return {
		id: `topic-${name}` as Topic['id'],
		courseId: 'course' as Topic['courseId'],
		name,
		order,
		placement: 'unread',
		priority: 'normal',
		createdAt: 0,
		updatedAt: 0,
		deviceId: 'device' as Topic['deviceId'],
		...extra
	} as Topic;
}

function planned(name: string, extra: Partial<PlannedTopic> = {}): PlannedTopic {
	return { name, priority: 'normal', from: [], chunks: [], notes: [], ...extra };
}

/** @see Decisions log "UX pass Q7", "UX pass Q8", "Import v2: topics by key" */
describe('topicMatches', () => {
	const osi = topic('OSI', 0, { key: 'osi', from: ['Lecture I'] });
	const tcp = topic('TCP', 1, { key: 'tcp', from: ['Lecture II'] });
	const udp = topic('UDP', 2, { key: 'udp', from: ['Lecture II', 'Lecture III'] });
	const all = [osi, tcp, udp];

	it('returns the same-key topic alone, even when another topic shares a lecture', () => {
		const result = topicMatches(all, planned('Anything', { key: 'osi', from: ['Lecture II'] }));
		expect(result.map((t) => t.id)).toEqual([osi.id]);
	});

	it('returns every topic sharing a lecture, in course order', () => {
		const result = topicMatches(
			all,
			planned('New', { key: 'new', from: ['Lecture 3', 'Lecture 2'] })
		);
		expect(result.map((t) => t.id)).toEqual([tcp.id, udp.id]);
	});

	it('matches lectures by value (Arabic vs Roman)', () => {
		const result = topicMatches(all, planned('New', { key: 'new', from: ['Lecture 1'] }));
		expect(result.map((t) => t.id)).toEqual([osi.id]);
	});

	it('falls back to the same-name topic when no key or lecture matches', () => {
		const result = topicMatches(all, planned('TCP', { from: ['Lecture IX'] }));
		expect(result.map((t) => t.id)).toEqual([tcp.id]);
	});

	it('does not add the same-name topic once a lecture matched', () => {
		const result = topicMatches(all, planned('UDP', { from: ['Lecture I'] }));
		expect(result.map((t) => t.id)).toEqual([osi.id]);
	});

	it('returns nothing when nothing overlaps', () => {
		expect(topicMatches(all, planned('Routing', { key: 'routing', from: ['Lecture 9'] }))).toEqual(
			[]
		);
		expect(topicMatches([], planned('Routing'))).toEqual([]);
	});

	it('does not match topics with no lectures on empty from', () => {
		const bare = topic('Bare', 3);
		expect(topicMatches([...all, bare], planned('Other', { from: [] }))).toEqual([]);
	});
});

describe('defaultChoice', () => {
	const a = topic('A', 0);
	const b = topic('B', 1);

	it('no match: a new topic', () => {
		expect(defaultChoice([])).toEqual({ kind: 'new' });
	});

	it('one match: update that topic', () => {
		expect(defaultChoice([a])).toEqual({ kind: 'update', topicId: a.id });
	});

	it('several matches: no preselection', () => {
		expect(defaultChoice([a, b])).toBeUndefined();
	});
});
