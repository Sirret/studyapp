import { describe, expect, it } from 'vitest';
import { READING_SPLIT_OVER_WORDS, READING_TARGET_WORDS } from '#lib/config/defaults.ts';
import { splitParagraphs } from '#lib/engine/paragraphs.ts';

// @see docs/BUILD_PLAN.md Decisions log "UX pass 2d paragraphs"; UX_FIX_PASS B item 8.

const wc = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const words = (s: string): string[] => s.split(/\s+/).filter(Boolean);

/** A sentence of exactly n words ending in a full stop. */
function sentence(n: number, tag = 's'): string {
	const w = [`${tag.toUpperCase()}first`];
	while (w.length < n) w.push('word');
	w[n - 1] = n === 1 ? `${tag.toUpperCase()}only.` : `${w[n - 1]}.`;
	return w.join(' ');
}
const sentences = (ns: number[], sep = ' '): string =>
	ns.map((n, i) => sentence(n, `s${i}x`)).join(sep);
const filler = (n: number): string => Array.from({ length: n }, () => 'word').join(' ');

/** ~100 words with ONE candidate break: word 60 is `token`, word 61 is `next`. */
function withCandidate(token: string, next: string): string {
	return `${filler(READING_TARGET_WORDS - 1)} ${token} ${next} ${filler(39)}`;
}

describe('splitParagraphs: blank-line paragraphs', () => {
	it('keeps blank-line paragraphs as they are, trimmed', () => {
		const { result, trace } = splitParagraphs('  First para.  \n\n\tSecond para.\t\n\n\nThird.');
		expect(result).toEqual(['First para.', 'Second para.', 'Third.']);
		expect(trace).toHaveLength(1);
		expect(trace[0]!.rule).toBe('blank-lines');
	});

	it('never splits a blank-line paragraph further, even over the limit', () => {
		const long = sentences([30, 30, 30, 30]);
		expect(wc(long)).toBeGreaterThan(READING_SPLIT_OVER_WORDS);
		const { result, trace } = splitParagraphs(`Short one.\n\n${long}`);
		expect(result).toEqual(['Short one.', long]);
		expect(trace[0]!.rule).toBe('blank-lines');
	});

	it('counts a line of only spaces as blank', () => {
		expect(splitParagraphs('A one.\n   \nB two.').result).toEqual(['A one.', 'B two.']);
	});

	it('produces no empty paragraphs from extra blank lines', () => {
		const { result } = splitParagraphs('\n\nA one.\n\n\n\n   \n\nB two.\n\n');
		expect(result).toEqual(['A one.', 'B two.']);
	});

	it('treats text with a single non-empty paragraph as one paragraph (short rule)', () => {
		const { result, trace } = splitParagraphs('\n\nOnly one.\n\n');
		expect(result).toEqual(['Only one.']);
		expect(trace[0]!.rule).toBe('short');
	});
});

describe('splitParagraphs: short paragraphs', () => {
	it('leaves a paragraph of at most READING_SPLIT_OVER_WORDS words untouched', () => {
		const text = sentences([40, 40]);
		expect(wc(text)).toBe(READING_SPLIT_OVER_WORDS - 0);
		const { result, trace } = splitParagraphs(text);
		expect(result).toEqual([text]);
		expect(trace).toHaveLength(1);
		expect(trace[0]!.rule).toBe('short');
	});

	it('leaves a small paragraph untouched', () => {
		const r = splitParagraphs('Just a line.');
		expect(r.result).toEqual(['Just a line.']);
		expect(r.trace[0]!.rule).toBe('short');
	});

	it('trims a short paragraph', () => {
		expect(splitParagraphs('   Hello there.  ').result).toEqual(['Hello there.']);
	});

	it('keeps single line breaks inside a paragraph', () => {
		expect(splitParagraphs('Line one.\nLine two.').result).toEqual(['Line one.\nLine two.']);
	});
});

describe('splitParagraphs: splitting long paragraphs', () => {
	it('splits one word over the limit (81 words) at the sentence end nearest the target', () => {
		const text = sentences([10, 10, 10, 10, 10, 10, 10, 10, 1]);
		expect(wc(text)).toBe(READING_SPLIT_OVER_WORDS + 1);
		const { result, trace } = splitParagraphs(text);
		expect(result.map(wc)).toEqual([READING_TARGET_WORDS, 21]);
		expect(trace).toHaveLength(1);
		expect(trace[0]!.rule).toBe('split');
	});

	it('cuts at the target and keeps a remainder of at most 80 words whole (130 words)', () => {
		const text = sentences(Array(13).fill(10));
		const { result } = splitParagraphs(text);
		expect(result.map(wc)).toEqual([READING_TARGET_WORDS, 70]);
		expect(result[0]).toBe(sentences(Array(6).fill(10)));
	});

	it('repeats while the rest is over the limit, and stops when the rest is exactly 80', () => {
		const text = sentences(Array(20).fill(10)); // 200 words
		const { result } = splitParagraphs(text);
		expect(result.map(wc)).toEqual([60, 60, 80]);
	});

	it('repeats several times for very long text', () => {
		const text = sentences(Array(40).fill(10)); // 400 words
		const { result } = splitParagraphs(text);
		expect(result.map(wc)).toEqual([60, 60, 60, 60, 60, 60, 40]);
	});

	it('picks the nearest sentence end when it lies after the target', () => {
		// ends at 45, 70, (120 = text end). 70 is 10 away, 45 is 15 away.
		const { result } = splitParagraphs(sentences([45, 25, 50]));
		expect(result.map(wc)).toEqual([70, 50]);
	});

	it('picks the nearest sentence end when it lies before the target', () => {
		// ends at 52, 85: 52 is 8 away, 85 is 25 away.
		const { result } = splitParagraphs(sentences([52, 33, 40]));
		expect(result.map(wc)).toEqual([52, 73]);
	});

	it('breaks a tie between two equally near sentence ends in favour of the earlier', () => {
		// ends at 40, 80: both 20 from 60 (default target).
		const { result } = splitParagraphs(sentences([40, 40, 40]));
		expect(result.map(wc)).toEqual([40, 80]);
		// ends at 55 and 65: both 5 from 60.
		const r2 = splitParagraphs(sentences([55, 10, 30, 30]));
		expect(r2.result.map(wc)).toEqual([55, 70]);
	});

	it('measures the next target from the current start, not the text start', () => {
		// 50-word sentences: ends 50,100,150,200. First cut nearest 60 -> 50; rest 150
		// -> from new start, ends at 50,100: nearest 60 -> 50; rest 100 -> 50; rest 50.
		const { result } = splitParagraphs(sentences([50, 50, 50, 50]));
		expect(result.map(wc)).toEqual([50, 50, 50, 50]);
	});

	it('never splits mid-sentence: one 120-word sentence stays whole', () => {
		const text = sentence(120);
		const { result, trace } = splitParagraphs(text);
		expect(result).toEqual([text]);
		expect(trace[0]!.rule).toBe('split');
	});

	it("does not treat the text's own end as a break point", () => {
		const text = sentences([100]);
		expect(splitParagraphs(text).result).toEqual([text]);
	});

	it('keeps the remainder whole when no sentence end is left', () => {
		// one sentence end at 30, then a 100-word sentence. Cut at 30; rest stays whole.
		const { result } = splitParagraphs(sentences([30, 100]));
		expect(result.map(wc)).toEqual([30, 100]);
	});

	it('keeps whitespace inside parts as written and trims the parts', () => {
		const text = `  ${sentences(Array(13).fill(10), '  ')}  `;
		const { result } = splitParagraphs(text);
		expect(result[0]).toBe(sentences(Array(6).fill(10), '  '));
		const full = sentences(Array(13).fill(10), '  ');
		expect(result[1]).toBe(full.slice(full.indexOf('S6X')).trim());
		for (const p of result) expect(p).toBe(p.trim());
	});

	it('keeps single line breaks inside parts of a split paragraph', () => {
		const text = sentences(Array(13).fill(10), '\n');
		const { result } = splitParagraphs(text);
		expect(result).toHaveLength(2);
		expect(result[0]).toContain('\n');
		expect(result[0]!.split('\n')).toHaveLength(6);
	});
});

describe('splitParagraphs: what counts as a sentence end', () => {
	const breaks = (text: string): boolean => splitParagraphs(text).result.length > 1;

	it('control: a plain full stop followed by a capital breaks at the target', () => {
		const { result } = splitParagraphs(withCandidate('end.', 'Next'));
		expect(result.map(wc)).toEqual([60, 40]);
	});

	it.each(['end?', 'end!'])('breaks after %s', (token) => {
		expect(breaks(withCandidate(token, 'Next'))).toBe(true);
	});

	it.each(['end."', "end.'", 'end.)', 'end.]', 'end.”', 'end.’', 'end?"', 'end!)'])(
		'allows a closing quote or bracket after the mark (%s)',
		(token) => {
			const { result } = splitParagraphs(withCandidate(token, 'Next'));
			expect(result.map(wc)).toEqual([60, 40]);
		}
	);

	it.each(['Next', '3rd', '"Quoted', "'Quoted", '(Paren', '[Bracket', '“Curly', '‘Single'])(
		'breaks when the next word starts with an uppercase letter, digit or opening quote/bracket (%s)',
		(next) => {
			expect(breaks(withCandidate('end.', next))).toBe(true);
		}
	);

	it('does not break when the next word is lowercase', () => {
		expect(breaks(withCandidate('end.', 'next'))).toBe(false);
	});

	it.each([
		'e.g.',
		'i.e.',
		'etc.',
		'cf.',
		'vs.',
		'approx.',
		'Dr.',
		'Mr.',
		'Mrs.',
		'Ms.',
		'Prof.',
		'Fig.',
		'No.',
		'St.'
	])('never breaks after the abbreviation %s', (abbr) => {
		expect(breaks(withCandidate(abbr, 'Next'))).toBe(false);
	});

	it.each(['E.G.', 'I.E.', 'ETC.', 'DR.', 'dr.', 'prof.', 'FIG.', 'Approx.'])(
		'matches abbreviations case-insensitively (%s)',
		(abbr) => {
			expect(breaks(withCandidate(abbr, 'Next'))).toBe(false);
		}
	);

	it.each(['J.', 'a.', 'Z.'])('never breaks after a single-letter initial (%s)', (initial) => {
		expect(breaks(withCandidate(initial, 'Smith'))).toBe(false);
	});

	it('never breaks inside a decimal such as 3.5', () => {
		expect(breaks(withCandidate('3.5', 'Next'))).toBe(false);
		expect(breaks(`${filler(58)} costs 3.5 Units ${filler(40)}`)).toBe(false);
	});

	it('skips an abbreviation and uses the real sentence end instead', () => {
		// abbreviation at 60, real end at 80 (the only valid break; 100 is the text end).
		const text = `${filler(59)} Dr. Smith ${filler(18)} done. Then ${filler(19)}`;
		const { result } = splitParagraphs(text);
		expect(result.map(wc)).toEqual([80, 20]);
	});
});

describe('splitParagraphs: blank input', () => {
	it.each(['', '   ', '\n\n  \n\t'])('returns [] for blank text (%j)', (t) => {
		const { result, trace } = splitParagraphs(t);
		expect(result).toEqual([]);
		expect(trace).toHaveLength(1);
	});
});

describe('splitParagraphs: determinism and invariants', () => {
	it('is deterministic, including the trace', () => {
		const text = sentences(Array(17).fill(10));
		expect(splitParagraphs(text)).toEqual(splitParagraphs(text));
	});

	it('always returns exactly one trace entry with a known rule', () => {
		for (const t of ['', 'Hi.', 'A.\n\nB.', sentences(Array(15).fill(10))]) {
			const { trace } = splitParagraphs(t);
			expect(trace).toHaveLength(1);
			expect(['blank-lines', 'short', 'split']).toContain(trace[0]!.rule);
		}
	});

	it('property: words are preserved in order and non-final parts end at a sentence end', () => {
		let seed = 12345;
		const rnd = (n: number): number => {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			return seed % n;
		};
		const vocab = [
			'alpha',
			'beta',
			'Gamma',
			'3.5',
			'e.g.',
			'Dr.',
			'J.',
			'etc.',
			'vs.',
			'of',
			'the',
			'Fig.',
			'(x)'
		];
		const ends = ['.', '?', '!', '."', '.)'];
		const sentenceEnd = /[.?!]["')\]”’]*$/;
		for (let i = 0; i < 200; i++) {
			const parts: string[] = [];
			const total = 1 + rnd(300);
			for (let k = 0; k < total; k++) {
				let w = vocab[rnd(vocab.length)]!;
				if (rnd(9) === 0) w = `${rnd(2) ? 'The' : 'the'}${k}${ends[rnd(ends.length)]!}`;
				parts.push(w);
			}
			const sep = rnd(3) === 0 ? '\n' : ' ';
			const input = parts.join(sep);
			const { result } = splitParagraphs(input);
			expect(result.join(' ').split(/\s+/).filter(Boolean)).toEqual(words(input));
			for (const p of result) {
				expect(p).toBe(p.trim());
				expect(p).not.toBe('');
			}
			for (const p of result.slice(0, -1)) {
				expect(sentenceEnd.test(p)).toBe(true);
			}
		}
	});

	it('property: words are preserved with blank-line paragraphs too', () => {
		const input = `${sentences([30, 30, 30, 30])}\n\n  \nTail para here.\n\n${sentences([5])}`;
		const { result } = splitParagraphs(input);
		expect(result.join(' ').split(/\s+/).filter(Boolean)).toEqual(words(input));
	});
});
