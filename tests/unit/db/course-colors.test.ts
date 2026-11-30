import { describe, expect, it } from 'vitest';
import { bookColorOf, nextBookColor, PASTEL_TO_BOOK } from '#lib/db/course-colors.ts';
import { CourseColorSchema } from '#lib/db/schemas/common.ts';

/** Book colours (DESIGN §4.1; Decisions log "UX pass Q3"). */
describe('course colours', () => {
	const books = CourseColorSchema.options;

	it('a new course takes the first colour no other course uses, then cycles', () => {
		expect(nextBookColor([])).toBe('oxblood');
		expect(nextBookColor(['oxblood', 'night'])).toBe('pine');
		expect(nextBookColor([...books])).toBe('oxblood');
		expect(nextBookColor([...books, 'oxblood'])).toBe('pine');
	});

	it('reads stored values: book colours kept, pastels mapped by hue, anything else unknown', () => {
		for (const book of books) expect(bookColorOf(book)).toBe(book);
		expect(Object.keys(PASTEL_TO_BOOK).map(bookColorOf)).toEqual([
			'plum',
			'blush',
			'pine',
			'slate',
			'oxblood',
			'brass'
		]);
		for (const other of ['magenta', '', undefined, 3, 'toString']) {
			expect(bookColorOf(other)).toBeUndefined();
		}
	});
});
