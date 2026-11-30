import { CourseColorSchema, type CourseColor } from './schemas/common.ts';

/**
 * Course book colours: which one a new course takes, and how a value stored before the book
 * colours (the pastel set) reads now. Used by the Dexie v4 upgrade and new courses; a Phase 9
 * restore of an older backup maps colours the same way.
 *
 * @see DESIGN §4.1; DATA_MODEL §3.1; Decisions log "UX pass Q3"
 */

/** The pastel colours stored before Dexie v4, mapped by hue. */
export const PASTEL_TO_BOOK: Readonly<Record<string, CourseColor>> = {
	lavender: 'plum',
	peach: 'blush',
	sage: 'pine',
	sky: 'slate',
	rose: 'oxblood',
	butter: 'brass'
};

/** A stored colour as a book colour: kept when it is one, mapped when pastel, else undefined. */
export function bookColorOf(value: unknown): CourseColor | undefined {
	const parsed = CourseColorSchema.safeParse(value);
	if (parsed.success) return parsed.data;
	return typeof value === 'string' && Object.hasOwn(PASTEL_TO_BOOK, value)
		? PASTEL_TO_BOOK[value]
		: undefined;
}

/** The first book colour (in order) no other course uses; when all are used, cycling by count. */
export function nextBookColor(used: readonly CourseColor[]): CourseColor {
	const colors = CourseColorSchema.options;
	const taken = new Set(used);
	return (
		colors.find((color) => !taken.has(color)) ??
		(colors[used.length % colors.length] as CourseColor)
	);
}
