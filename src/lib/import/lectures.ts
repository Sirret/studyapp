import { LECTURE_NUMBER_MAX } from '#lib/config/defaults.ts';

/** A lecture written only as a roman numeral or a number ("V", "12"). */
const BARE_LECTURE = /^(?:[IVXLCDM]+|\d+)$/i;
const LECTURE_PREFIX = 'Lecture ';

/** "lecture v" → "Lecture V"; "V" → "Lecture V"; anything else as written. */
function normalizeOne(raw: string): string {
	const text = raw.trim().replace(/\s+/g, ' ');
	const named = /^lecture\s+(.+)$/i.exec(text);
	const number = named?.[1] ?? text;
	if (!BARE_LECTURE.test(number)) return text;
	return LECTURE_PREFIX + (/^\d+$/.test(number) ? number : number.toUpperCase());
}

/**
 * `from: Lecture I, Lecture V` or `from: I, V`: the lecture names a topic came from, normalised to
 * "Lecture I" so re-imports match whichever way the chatbot wrote them. Empty parts are dropped.
 *
 * @see docs/PROMPTS.md §3 FORMAT, §7 and Decisions log (Import v2: topics by key)
 */
export function normalizeFrom(raw: string): string[] {
	return raw
		.split(',')
		.map(normalizeOne)
		.filter((name) => name !== '');
}

/**
 * A lecture's number by value: "Lecture 1", "Lecture I", "lecture i", "I" and "1" are all 1.
 * Arabic or Roman numerals from 1 to `LECTURE_NUMBER_MAX`; anything else (a name, "Lecture 0",
 * "Lecture 51", a malformed numeral like "IIII") is null and compares as text.
 *
 * @see Decisions log "UX pass Q8"
 */
export function lectureNumber(name: string): number | null {
	const text = name.trim().replace(/\s+/g, ' ');
	const number = (/^lecture\s+(.+)$/i.exec(text)?.[1] ?? text).toUpperCase();
	const value = /^\d+$/.test(number) ? Number(number) : ROMAN_VALUES.get(number);
	return value !== undefined && value >= 1 && value <= LECTURE_NUMBER_MAX ? value : null;
}

/** Roman numeral symbols, largest first, with the subtractive pairs (IV, IX, XL…). */
const ROMAN_SYMBOLS: readonly (readonly [number, string])[] = [
	[1000, 'M'],
	[900, 'CM'],
	[500, 'D'],
	[400, 'CD'],
	[100, 'C'],
	[90, 'XC'],
	[50, 'L'],
	[40, 'XL'],
	[10, 'X'],
	[9, 'IX'],
	[5, 'V'],
	[4, 'IV'],
	[1, 'I']
];

/** The canonical numeral of a number ("IV", never "IIII"). */
function toRoman(value: number): string {
	let rest = value;
	let numeral = '';
	for (const [size, symbol] of ROMAN_SYMBOLS) {
		for (; rest >= size; rest -= size) numeral += symbol;
	}
	return numeral;
}

/** Every canonical numeral from 1 to `LECTURE_NUMBER_MAX`, so malformed ones read as text. */
const ROMAN_VALUES = new Map(
	Array.from({ length: LECTURE_NUMBER_MAX }, (_, i) => [toRoman(i + 1), i + 1] as const)
);

/** What a lecture compares by: its number when it has one, else its normalised name. */
function lectureIdentity(name: string): string {
	const value = lectureNumber(name);
	return value === null ? normalizeOne(name).toLowerCase() : `#${value}`;
}

/**
 * Whether two topics share a lecture: by number when a name has one ("Lecture 1" = "Lecture I"),
 * else by normalised name, without case.
 *
 * @see Decisions log "UX pass Q8", "UX pass 2e import"
 */
export function sharesLecture(a: readonly string[], b: readonly string[]): boolean {
	const names = new Set(a.map(lectureIdentity));
	return b.some((name) => names.has(lectureIdentity(name)));
}
