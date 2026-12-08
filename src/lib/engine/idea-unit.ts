import { IDEA_SELF_TICKS_FULL, KEY_WORD_GAP_MAX, STEM_MIN_LETTERS } from '#lib/config/defaults.ts';
import type { Weight } from '#lib/db/schemas/common.ts';
import { allowedEdits, normalizeAnswer, osaDistance, textLength } from './grading.ts';
import type { Traced } from './trace.ts';

/** An idea-unit grade. @see Decisions log "Phase 8.6 Q1" */
export interface IdeaUnitGrade {
	/** Every key word is ticked. */
	correct: boolean;
	/**
	 * `full` when at most `IDEA_SELF_TICKS_FULL` ticks were the student's own (not pre-ticked);
	 * `recognition` with more.
	 */
	weight: Weight;
	/** Key word indexes the typed text matches (what the app pre-ticked). */
	preTicked: number[];
	/** Key word indexes left unticked, ascending. */
	missing: number[];
}

/**
 * A light stem for matching word forms ("monitoring" → "monitor", "reviews" → "review",
 * "studies" → "study"): `ies` → `y`, else one of `ing`, `ed`, `es`, `s` is stripped, each only
 * while at least `STEM_MIN_LETTERS` letters remain; other words are returned unchanged.
 *
 * @see Decisions log "Definition boxes"
 */
export function stemWord(word: string): string {
	const keeps = (suffix: string) =>
		word.endsWith(suffix) && [...word].length - suffix.length >= STEM_MIN_LETTERS;
	if (keeps('ies')) return `${word.slice(0, -3)}y`;
	const suffix = ['ing', 'ed', 'es', 's'].find(keeps);
	return suffix ? word.slice(0, -suffix.length) : word;
}

/** Two stems match when equal, or when one is the other with its last letter doubled (controll/control). */
function sameStem(a: string, b: string): boolean {
	if (a === b) return true;
	const [long, short] = a.length > b.length ? [a, b] : [b, a];
	return (
		long.length === short.length + 1 && long.startsWith(short) && long.endsWith(short.slice(-1))
	);
}

/** One typed word stands for one key-word word: equal, the same stem, or within its tolerance. */
function sameWord(typed: string, key: string): boolean {
	if (typed === key || sameStem(stemWord(typed), stemWord(key))) return true;
	return osaDistance(typed, key) <= allowedEdits(textLength(key));
}

/**
 * True when `keys` appear in `words` in order, starting at `from`, each next one at most
 * `KEY_WORD_GAP_MAX` words after the previous.
 */
function inOrder(
	words: readonly string[],
	keys: readonly string[],
	from: number,
	gap: number
): boolean {
	const [first, ...rest] = keys;
	if (first === undefined) return true;
	const last = Math.min(words.length - 1, from + gap);
	for (let at = from; at <= last; at += 1) {
		if (sameWord(words[at] ?? '', first) && inOrder(words, rest, at + 1, KEY_WORD_GAP_MAX)) {
			return true;
		}
	}
	return false;
}

/** A key word (or one `/` alternative) held whole, or word by word in order with small gaps. */
function holdsLoosely(words: readonly string[], key: string): boolean {
	return holds(words, key) || inOrder(words, key.split(' '), 0, words.length);
}

/** A key word matches as itself, or through any of its `/`-separated alternatives. */
function keyMatches(words: readonly string[], key: string): boolean {
	if (holdsLoosely(words, key)) return true;
	if (!key.includes('/')) return false;
	return key
		.split('/')
		.map(normalizeAnswer)
		.some((alternative) => alternative !== '' && holdsLoosely(words, alternative));
}

/** True when some run of `key`'s word count in `words` equals it, or is within its tolerance. */
function holds(words: readonly string[], key: string): boolean {
	const size = key.split(' ').length;
	const tolerance = allowedEdits(textLength(key));
	for (let start = 0; start + size <= words.length; start += 1) {
		const window = words.slice(start, start + size).join(' ');
		if (window === key || osaDistance(window, key) <= tolerance) return true;
	}
	return false;
}

/**
 * The key words the typed text holds, as ascending indexes: a key word matches when its
 * normalised form (`normalizeAnswer`) appears in the normalised typed text as whole words, or a
 * fuzzy match within `allowedEdits` of the key word's length; or when its words appear in order,
 * each equal, of the same stem (`stemWord`) or within tolerance, with at most `KEY_WORD_GAP_MAX`
 * other words between two of them; or when any of its `/` alternatives matches that way. These
 * are pre-ticked for the student.
 *
 * @see SESSION_NOTES D3 ("the app pre-ticks keyword matches"), BUILD_PLAN §5.1 row ideaUnit and
 *   Decisions log "Definition boxes"
 */
export function matchKeyWords(typed: string, keyWords: readonly string[]): Traced<number[]> {
	const text = normalizeAnswer(typed);
	const words = text === '' ? [] : text.split(' ');
	const result: number[] = [];
	keyWords.forEach((keyWord, index) => {
		const key = normalizeAnswer(keyWord);
		if (key !== '' && keyMatches(words, key)) result.push(index);
	});
	return {
		result,
		trace: [{ rule: 'ideaUnit.match', keyWords: keyWords.length, matched: result }]
	};
}

/**
 * Grades an idea-unit answer: correct when every key word index is in `ticked`; weight `full` when
 * at most `IDEA_SELF_TICKS_FULL` ticked indexes are not pre-ticked (`matchKeyWords(typed,
 * keyWords)`), else `recognition`.
 * Out-of-range or repeated ticks are ignored. A note with no key words can't be graded this way
 * (throws; the builder falls back to `cloze`).
 *
 * @see BUILD_PLAN §5.1 row ideaUnit and Decisions log "Phase 8.6 Q1", "Definition boxes"
 */
export function gradeIdeaUnit(input: {
	typed: string;
	keyWords: readonly string[];
	ticked: readonly number[];
}): Traced<IdeaUnitGrade> {
	const { keyWords } = input;
	if (keyWords.length === 0) throw new Error('An idea-unit answer needs key words');
	const { result: preTicked, trace } = matchKeyWords(input.typed, keyWords);
	const ticked = new Set(
		input.ticked.filter((i) => Number.isInteger(i) && i >= 0 && i < keyWords.length)
	);
	const missing = keyWords.map((_word, i) => i).filter((i) => !ticked.has(i));
	const pre = new Set(preTicked);
	const selfTicks = [...ticked].filter((i) => !pre.has(i)).length;
	const result: IdeaUnitGrade = {
		correct: missing.length === 0,
		weight: selfTicks > IDEA_SELF_TICKS_FULL ? 'recognition' : 'full',
		preTicked,
		missing
	};
	trace.push({ rule: 'ideaUnit.grade', correct: result.correct, weight: result.weight, missing });
	return { result, trace };
}
