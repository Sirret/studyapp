import { describe, expect, it } from 'vitest';
import { checkResponse } from '#lib/engine/exercise-check.ts';
import type { ListSpec } from '#lib/engine/exercise-spec.ts';
import {
	gradeListTyped,
	listPath,
	listRequired,
	markListEntries
} from '#lib/engine/list-grading.ts';
import { cardId } from './fixtures.ts';

/**
 * Long lists: name N of M. Marks per typed box, duplicates counted once, the verdict's `list`
 * summary, and the shorter path.
 *
 * @see Decisions log "Long lists: name N of M; full list optional"
 */

const ITEMS = ['virus', 'worm', 'trojan', 'ransomware', 'spyware', 'adware', 'keylogger'];
const marks = (typed: string[]) => markListEntries(ITEMS, typed);
const grade = (typed: string[], required = listRequired(ITEMS.length)) =>
	gradeListTyped({ cardId: cardId(1), items: ITEMS, typed, required }).result;

describe('listPath and listRequired for long lists', () => {
	it('listPath is listAll alone for 1 to 3 items', () => {
		for (const m of [1, 2, 3]) expect(listPath(m)).toEqual(['listAll']);
	});

	it('listPath is pick, not, N for 4 to 10 items and never listAll', () => {
		for (let m = 4; m <= 10; m += 1) {
			expect(listPath(m)).toEqual(['listPick', 'listNot', 'listN']);
			expect(listPath(m)).not.toContain('listAll');
		}
	});

	it('listRequired(7) is 4', () => {
		expect(listRequired(7)).toBe(4);
	});
});

describe('markListEntries', () => {
	it('marks an exact item right, with its item index', () => {
		expect(marks(['worm'])).toEqual([{ index: 0, mark: 'right', item: 1 }]);
	});

	it('marks a fuzzy match a typo and gives the matched item', () => {
		expect(marks(['ransomwar'])).toEqual([{ index: 0, mark: 'typo', item: 3 }]);
	});

	it('marks a second box naming the same item a duplicate (item = the named item)', () => {
		expect(marks(['virus', 'virus'])).toEqual([
			{ index: 0, mark: 'right', item: 0 },
			{ index: 1, mark: 'duplicate', item: 0 }
		]);
	});

	it('marks a typo of an already-named item a duplicate', () => {
		expect(marks(['ransomware', 'ransomwar'])).toEqual([
			{ index: 0, mark: 'right', item: 3 },
			{ index: 1, mark: 'duplicate', item: 3 }
		]);
	});

	it('marks a box naming no item wrong, with item null', () => {
		expect(marks(['banana'])).toEqual([{ index: 0, mark: 'wrong', item: null }]);
	});

	it('gives empty boxes no mark but keeps later boxes indexes', () => {
		expect(marks(['', 'worm', '   ', 'banana'])).toEqual([
			{ index: 1, mark: 'right', item: 1 },
			{ index: 3, mark: 'wrong', item: null }
		]);
	});

	it('returns marks in box order', () => {
		const out = marks(['trojan', 'banana', 'virus', 'trojan']);
		expect(out.map((m) => m.index)).toEqual([0, 1, 2, 3]);
		expect(out.map((m) => m.mark)).toEqual(['right', 'wrong', 'right', 'duplicate']);
	});

	it('returns no marks for no boxes or only empty boxes', () => {
		expect(marks([])).toEqual([]);
		expect(marks(['', ''])).toEqual([]);
	});

	it('ignores case and surrounding spaces like the grader', () => {
		expect(marks(['  VIRUS '])).toEqual([{ index: 0, mark: 'right', item: 0 }]);
	});

	it('agrees with gradeListTyped: right, typo and first-time items are exactly the valid ones', () => {
		const typed = ['virus', 'worm', 'worm', 'bananna', 'spywar', ''];
		const counted = markListEntries(ITEMS, typed)
			.filter((m) => m.mark === 'right' || m.mark === 'typo')
			.map((m) => m.item)
			.sort();
		expect(counted).toEqual(grade(typed, 1).valid);
	});

	it('is deterministic', () => {
		expect(marks(['virus', 'x', 'virus'])).toEqual(marks(['virus', 'x', 'virus']));
	});
});

describe('gradeListTyped with duplicates, typos and partial answers (7 items, 4 needed)', () => {
	it('4 right is correct', () => {
		const g = grade(['virus', 'worm', 'trojan', 'adware']);
		expect(g.correct).toBe(true);
		expect(g.valid).toHaveLength(4);
	});

	it('3 right plus 1 duplicate is not correct (valid is 3)', () => {
		const g = grade(['virus', 'worm', 'trojan', 'virus']);
		expect(g.valid).toEqual([0, 1, 2]);
		expect(g.correct).toBe(false);
	});

	it('a typo counts toward N', () => {
		expect(grade(['virus', 'worm', 'trojan', 'ransomwar']).correct).toBe(true);
	});

	it('a typo of an already-named item counts once', () => {
		const g = grade(['ransomware', 'ransomwar', 'virus', 'worm']);
		expect(g.valid).toEqual([0, 1, 3]);
		expect(g.correct).toBe(false);
	});

	it('naming N of M is correct even when not all M were named', () => {
		const g = grade(['virus', 'worm', 'trojan', 'spyware']);
		expect(g.correct).toBe(true);
		expect(g.valid.length).toBeLessThan(ITEMS.length);
	});

	it('wrong boxes do not stop a correct answer', () => {
		expect(grade(['virus', 'x', 'worm', 'y', 'trojan', 'spyware']).correct).toBe(true);
	});

	it('empty boxes are ignored', () => {
		expect(grade(['', 'virus', '', 'worm', 'trojan', '', 'spyware']).correct).toBe(true);
	});

	it('is incorrect below N and correct at exactly N', () => {
		expect(grade(['virus', 'worm', 'trojan']).correct).toBe(false);
		expect(grade(['virus', 'worm', 'trojan', 'adware']).correct).toBe(true);
	});
});

describe('checkResponse verdict.list', () => {
	const typedSpec: ListSpec = {
		shape: 'list',
		kind: 'listN',
		cardId: cardId(1),
		prompt: 'Malware types',
		instruction: '',
		entry: 'type',
		items: ITEMS,
		required: 4,
		options: [],
		correct: []
	};
	const pickSpec: ListSpec = {
		...typedSpec,
		kind: 'listPick',
		entry: 'pick',
		options: ['spyware', 'phishing', 'virus', 'sniffing', 'worm', 'trojan', 'adware'].map(
			(text) => ({ text })
		),
		correct: [0, 2, 4, 5, 6]
	};

	it('typed: carries entries, named item indexes, required and total', () => {
		const typed = ['virus', '', 'worm', 'worm', 'banana', 'trojan', 'ransomwar'];
		const verdict = checkResponse(typedSpec, { shape: 'list', typed, picked: [] }).result;
		expect(verdict.list).toEqual({
			entries: markListEntries(ITEMS, typed),
			named: [0, 1, 2, 3],
			required: 4,
			total: ITEMS.length
		});
		expect(verdict.correct).toBe(true);
	});

	it('typed: three right plus a duplicate is not correct and names three items', () => {
		const verdict = checkResponse(typedSpec, {
			shape: 'list',
			typed: ['virus', 'worm', 'trojan', 'virus'],
			picked: []
		}).result;
		expect(verdict.correct).toBe(false);
		expect(verdict.list?.named).toEqual([0, 1, 2]);
		expect(verdict.list?.entries.map((e) => e.mark)).toEqual([
			'right',
			'right',
			'right',
			'duplicate'
		]);
	});

	it('pick: entries is empty and named is the picked right option indexes', () => {
		const verdict = checkResponse(pickSpec, {
			shape: 'list',
			typed: [],
			picked: [6, 0, 1, 2]
		}).result;
		expect(verdict.list?.entries).toEqual([]);
		expect(verdict.list?.named).toEqual([0, 2, 6]);
		expect(verdict.list?.required).toBe(4);
		expect(verdict.list?.total).toBe(ITEMS.length);
	});
});
