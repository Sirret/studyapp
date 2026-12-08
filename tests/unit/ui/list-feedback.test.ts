import { describe, expect, it } from 'vitest';
import { markText, startingBoxes } from '#lib/exercises/list-marks.ts';
import type { ExerciseSpec, ExerciseVerdict } from '#lib/services/study-types.ts';
import {
	claimable,
	claimLine,
	headingOf,
	isTypingTarget,
	revealOf
} from '../../../src/routes/study/[sessionId]/feedback-text.ts';

/** Decisions log "Long lists: name N of M; full list optional", "I was right on every typed format", "Skip". */

const ITEMS = ['virus', 'worm', 'trojan'];

function listVerdict(correct: boolean, named: number[]): ExerciseVerdict {
	return {
		correct,
		reveal: ITEMS,
		marks: [],
		list: { entries: [], named, required: 2, total: 3 }
	};
}

describe('markText', () => {
	it('gives each mark its symbol', () => {
		const symbol = (mark: 'right' | 'typo' | 'duplicate' | 'wrong') =>
			markText({ index: 0, mark, item: mark === 'wrong' ? null : 0 }, ITEMS).symbol;
		expect([symbol('right'), symbol('typo'), symbol('duplicate'), symbol('wrong')]).toEqual([
			'✓',
			'~',
			'2x',
			'✗'
		]);
	});

	it('shows the right spelling only for a typo', () => {
		expect(markText({ index: 1, mark: 'typo', item: 1 }, ITEMS).spelling).toBe('worm');
		expect(markText({ index: 1, mark: 'right', item: 1 }, ITEMS).spelling).toBeUndefined();
	});
});

describe('startingBoxes', () => {
	it('opens N empty boxes', () => {
		expect(startingBoxes(null, 4)).toEqual(['', '', '', '']);
	});

	it('restores the boxes of a list response passed in', () => {
		const response = { shape: 'list' as const, typed: ['a', '', 'b'], picked: [] };
		expect(startingBoxes(response, 2)).toEqual(['a', '', 'b']);
	});
});

describe('list feedback text', () => {
	it('says "n of N needed" below N, and nothing when correct or not a list', () => {
		expect(headingOf(listVerdict(false, [0]))).toBe('1 of 2 needed');
		expect(headingOf(listVerdict(true, [0, 1]))).toBeUndefined();
		expect(headingOf({ correct: false, reveal: ['x'], marks: [] })).toBeUndefined();
	});

	it('leaves the answer to the list card itself', () => {
		expect(revealOf(listVerdict(false, []))).toEqual([]);
		expect(revealOf({ correct: false, reveal: ['x'], marks: [] })).toEqual(['x']);
	});
});

describe('I was right', () => {
	const spec = (shape: string, entry?: string) => ({ shape, entry }) as unknown as ExerciseSpec;

	it('is offered on every typed format and nothing else', () => {
		expect(claimable(spec('type'))).toBe(true);
		expect(claimable(spec('ideaUnit'))).toBe(true);
		expect(claimable(spec('list', 'type'))).toBe(true);
		expect(claimable(spec('list', 'pick'))).toBe(false);
		expect(claimable(spec('choose'))).toBe(false);
	});

	it('says what happened', () => {
		expect(claimLine('list', '', true)).toBe("Marked right. It won't come back this session.");
		expect(claimLine('type', 'subnet', true)).toBe(
			'Added "subnet" as accepted. It counts as right.'
		);
		expect(claimLine('type', 'subnet', false)).toContain('stays wrong');
	});
});

describe('isTypingTarget (the S key never skips while typing)', () => {
	it('is true for fields and editable text', () => {
		for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT']) {
			expect(isTypingTarget({ tagName } as unknown as EventTarget)).toBe(true);
		}
		expect(
			isTypingTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)
		).toBe(true);
	});

	it('is false for buttons, the page and nothing', () => {
		expect(isTypingTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
		expect(isTypingTarget({ tagName: 'BODY' } as unknown as EventTarget)).toBe(false);
		expect(isTypingTarget(null)).toBe(false);
	});
});
