import { describe, expect, it } from 'vitest';
import { examSummary } from '#lib/ui/exam/exam-text.ts';

/** UX_FIX_PASS B9: after saving, the form collapses to "Exam: <date> · Change". */
describe('examSummary', () => {
	it('names the weekday, day, month and year of a stored date', () => {
		expect(examSummary('2026-12-11', null)).toBe('Exam: Fri 11 Dec 2026');
		expect(examSummary('2027-01-04', null)).toBe('Exam: Mon 4 Jan 2027');
	});

	it('adds the start time when one is set', () => {
		expect(examSummary('2026-12-11', '09:30')).toBe('Exam: Fri 11 Dec 2026, 09:30');
	});

	it('shows a date that does not parse as stored', () => {
		expect(examSummary('2026-02-30', null)).toBe('Exam: 2026-02-30');
		expect(examSummary('soon', null)).toBe('Exam: soon');
	});
});
