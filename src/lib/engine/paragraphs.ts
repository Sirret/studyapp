import { READING_SPLIT_OVER_WORDS, READING_TARGET_WORDS } from '#lib/config/defaults.ts';
import type { Traced } from './trace.ts';

/** A word (run of non-space) and where it starts in the paragraph. */
interface Word {
	text: string;
	at: number;
}

/**
 * Words after which a full stop never ends a sentence (lower case). Language data, not a tunable,
 * so it stays here rather than in `config/defaults.ts`.
 */
const ABBREVIATIONS = new Set([
	'e.g.',
	'i.e.',
	'etc.',
	'cf.',
	'vs.',
	'approx.',
	'dr.',
	'mr.',
	'mrs.',
	'ms.',
	'prof.',
	'fig.',
	'no.',
	'st.'
]);

const CLOSERS = /["')\]”’]+$/u;
const OPENERS = /^["'([“‘]+/u;
const ENDS_SENTENCE = /[.?!]$/u;
const STARTS_SENTENCE = /^[\p{Lu}\p{N}"'([“‘]/u;
const INITIAL = /^\p{L}\.$/u;

/** Whether a sentence ends after `word`, given the word that follows. */
function endsSentence(word: string, next: string): boolean {
	const core = word.replace(CLOSERS, '');
	if (!ENDS_SENTENCE.test(core) || !STARTS_SENTENCE.test(next)) return false;
	if (!core.endsWith('.')) return true;
	const bare = core.replace(OPENERS, '');
	return !ABBREVIATIONS.has(bare.toLowerCase()) && !INITIAL.test(bare);
}

/** A place a paragraph may break: after word `index`, the next word starting at `next`. */
interface Break {
	index: number;
	next: number;
}

/** Every sentence end inside the paragraph (never its own end). */
function breaksOf(words: readonly Word[]): Break[] {
	const breaks: Break[] = [];
	words.forEach((word, index) => {
		const next = words[index + 1];
		if (next !== undefined && endsSentence(word.text, next.text)) {
			breaks.push({ index, next: next.at });
		}
	});
	return breaks;
}

/** The break nearest `READING_TARGET_WORDS` words after word `start`; a tie → the earlier one. */
function nearestBreak(breaks: readonly Break[], start: number): Break | null {
	let best: Break | null = null;
	let bestGap = Infinity;
	for (const at of breaks) {
		if (at.index < start) continue;
		const gap = Math.abs(at.index - start + 1 - READING_TARGET_WORDS);
		if (gap < bestGap) [best, bestGap] = [at, gap];
	}
	return best;
}

/** One long paragraph cut at sentence ends while the rest is over the limit. */
function splitLong(paragraph: string, words: readonly Word[]): string[] {
	const breaks = breaksOf(words);
	const parts: string[] = [];
	let start = 0;
	let from = 0;
	while (words.length - start > READING_SPLIT_OVER_WORDS) {
		const at = nearestBreak(breaks, start);
		if (at === null) break;
		parts.push(paragraph.slice(from, at.next).trim());
		[start, from] = [at.index + 1, at.next];
	}
	parts.push(paragraph.slice(from).trim());
	return parts;
}

/**
 * A reading section's paragraphs. Blank-line paragraphs are kept as they are; a text without
 * them is split into paragraphs of about `READING_TARGET_WORDS` words once it is over
 * `READING_SPLIT_OVER_WORDS`, always at a sentence end (never mid-sentence).
 *
 * @see UX_FIX_PASS B8; Decisions log "UX pass 2d paragraphs"
 */
export function splitParagraphs(text: string): Traced<string[]> {
	const paragraphs = text
		.split(/\n\s*\n/u)
		.map((part) => part.trim())
		.filter((part) => part !== '');
	if (paragraphs.length > 1) {
		return { result: paragraphs, trace: [{ rule: 'blank-lines', paragraphs: paragraphs.length }] };
	}
	const [paragraph] = paragraphs;
	if (paragraph === undefined) return { result: [], trace: [{ rule: 'short', words: 0 }] };
	const words = [...paragraph.matchAll(/\S+/gu)].map((m) => ({ text: m[0], at: m.index }));
	if (words.length <= READING_SPLIT_OVER_WORDS) {
		return { result: [paragraph], trace: [{ rule: 'short', words: words.length }] };
	}
	const result = splitLong(paragraph, words);
	return { result, trace: [{ rule: 'split', words: words.length, parts: result.length }] };
}

/**
 * A short text (a topic summary) as one line per sentence: its own line breaks first, then each
 * line at its sentence ends (the same rule as `splitParagraphs`, so never after "e.g." or "3.").
 *
 * @see UX_FIX_PASS B7 "Topic summary as short separate lines"; Decisions log "UX pass 2d-2 Learn"
 */
export function splitSentences(text: string): Traced<string[]> {
	const lines = text
		.split(/\n/u)
		.map((line) => line.trim())
		.filter((line) => line !== '');
	const result = lines.flatMap((line) => {
		const words = [...line.matchAll(/\S+/gu)].map((m) => ({ text: m[0], at: m.index }));
		const starts = [0, ...breaksOf(words).map((at) => at.next), line.length];
		return starts.slice(1).map((end, i) => line.slice(starts[i], end).trim());
	});
	return { result, trace: [{ rule: 'sentences', lines: lines.length, sentences: result.length }] };
}
