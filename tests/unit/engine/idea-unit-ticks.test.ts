import { describe, expect, it } from 'vitest';
import { IDEA_SELF_TICKS_FULL, KEY_WORD_GAP_MAX, STEM_MIN_LETTERS } from '#lib/config/defaults.ts';
import { checkResponse } from '#lib/engine/exercise-check.ts';
import type { IdeaUnitSpec } from '#lib/engine/exercise-spec.ts';
import { gradeIdeaUnit, matchKeyWords, stemWord } from '#lib/engine/idea-unit.ts';
import { cardId } from './fixtures.ts';

/**
 * Definition boxes: weight by the number of self-ticks, the final flag, light stemming and
 * word-gap key-word matching.
 *
 * @see Decisions log "Definition boxes"
 */

const match = (typed: string, keyWords: string[]) => matchKeyWords(typed, keyWords).result;

describe('gradeIdeaUnit weight by self-ticks', () => {
	const keys = ['alpha network', 'bravo protocol', 'charlie traffic', 'delta packets'];

	it('pre-ticked all but one and the student ticks the last: correct and full', () => {
		const typed = 'alpha network bravo protocol charlie traffic';
		const { result } = gradeIdeaUnit({ typed, keyWords: keys, ticked: [0, 1, 2, 3] });
		expect(result.preTicked).toEqual([0, 1, 2]);
		expect(result.correct).toBe(true);
		expect(result.weight).toBe('full');
	});

	it('IDEA_SELF_TICKS_FULL self-ticks still count as full', () => {
		const typed = 'alpha network bravo protocol charlie traffic';
		const ticked = [0, 1, 2, 3].slice(0, 3 + IDEA_SELF_TICKS_FULL);
		const { result } = gradeIdeaUnit({ typed, keyWords: keys, ticked });
		expect(result.weight).toBe('full');
	});

	it('one self-tick in general (fewer pre-ticks) is full', () => {
		const { result } = gradeIdeaUnit({
			typed: 'alpha network',
			keyWords: keys.slice(0, 2),
			ticked: [0, 1]
		});
		expect(result.weight).toBe('full');
	});

	it('two or more self-ticks is recognition', () => {
		const { result } = gradeIdeaUnit({
			typed: 'alpha network',
			keyWords: keys.slice(0, 3),
			ticked: [0, 1, 2]
		});
		expect(result.correct).toBe(true);
		expect(result.weight).toBe('recognition');
	});

	it('self-ticks are counted only among ticked words, not the pre-ticks', () => {
		const { result } = gradeIdeaUnit({
			typed: 'alpha network bravo protocol',
			keyWords: keys,
			ticked: [0, 1, 2, 3]
		});
		// 2 self-ticks (indexes 2 and 3).
		expect(result.weight).toBe('recognition');
	});
});

describe('checkIdeaUnit final flag', () => {
	const spec: IdeaUnitSpec = {
		shape: 'ideaUnit',
		kind: 'ideaUnit',
		cardId: cardId(1),
		prompt: 'Firewall',
		instruction: '',
		answer: 'A rule set that filters network traffic',
		keyWords: ['rule set', 'filters', 'network traffic']
	};
	const check = (typed: string, ticked: number[]) =>
		checkResponse(spec, { shape: 'ideaUnit', typed, ticked }).result;

	it('sets final: true on a correct answer with 2+ self-ticks', () => {
		const verdict = check('a firewall', [0, 1, 2]);
		expect(verdict.correct).toBe(true);
		expect(verdict.weight).toBe('recognition');
		expect(verdict.final).toBe(true);
	});

	it('does not set final on a wrong answer, even with 2+ self-ticks', () => {
		const verdict = check('a firewall', [0, 1]);
		expect(verdict.correct).toBe(false);
		expect(verdict.final).toBeUndefined();
	});

	it('does not set final on a one-self-tick (full) correct answer', () => {
		const verdict = check('a rule set that filters', [0, 1, 2]);
		expect(verdict.correct).toBe(true);
		expect(verdict.weight).not.toBe('recognition');
		expect(verdict.final).toBeUndefined();
	});

	it('does not set final when every tick was a pre-tick', () => {
		const verdict = check('a rule set that filters network traffic', [0, 1, 2]);
		expect(verdict.final).toBeUndefined();
	});
});

describe('stemWord', () => {
	it.each([
		['monitoring', 'monitor'],
		['reviews', 'review'],
		['studies', 'study'],
		['monitored', 'monitor'],
		['monitor', 'monitor']
	])('stems %s to %s', (word, stem) => {
		expect(stemWord(word)).toBe(stem);
	});

	it('leaves a word too short to strip unchanged ("bus", "is")', () => {
		expect(stemWord('bus')).toBe('bus');
		expect(stemWord('is')).toBe('is');
	});

	it('keeps at least STEM_MIN_LETTERS letters', () => {
		for (const word of ['bus', 'sing', 'used', 'goes', 'tied', 'running']) {
			expect(stemWord(word).length).toBeGreaterThanOrEqual(Math.min(STEM_MIN_LETTERS, word.length));
		}
	});
});

describe('matchKeyWords: word forms, alternatives, gaps and order', () => {
	it('matches a key word by its word form ("monitoring network traffic" holds "monitor")', () => {
		expect(match('monitoring network traffic', ['monitor'])).toEqual([0]);
	});

	it('matches the other way round: key "monitoring" in typed "monitored"', () => {
		expect(match('it was monitored daily', ['monitoring'])).toEqual([0]);
	});

	it('matches a plural to a singular key word', () => {
		expect(match('regular reviews of logs', ['review'])).toEqual([0]);
	});

	it('a key word with / matches either alternative alone', () => {
		expect(match('uses tcp for delivery', ['tcp/udp'])).toEqual([0]);
		expect(match('uses udp for delivery', ['tcp/udp'])).toEqual([0]);
		expect(match('uses icmp for delivery', ['tcp/udp'])).toEqual([]);
	});

	it('an alternative may be matched by word form', () => {
		expect(match('it filtering traffic', ['blocks/filter'])).toEqual([0]);
	});

	it('allows a gap: "controls network traffic" holds "controls traffic"', () => {
		expect(match('it controls network traffic', ['controls traffic'])).toEqual([0]);
	});

	it('allows up to KEY_WORD_GAP_MAX words between the key word words', () => {
		const gap = Array.from({ length: KEY_WORD_GAP_MAX }, (_, i) => `filler${'xyz'[i]}`).join(' ');
		expect(match(`it controls ${gap} traffic`, ['controls traffic'])).toEqual([0]);
	});

	it('rejects more than KEY_WORD_GAP_MAX words between them', () => {
		const gap = Array.from({ length: KEY_WORD_GAP_MAX + 1 }, (_, i) => `blorp${'xyz'[i]}`).join(
			' '
		);
		expect(match(`it controls ${gap} traffic`, ['controls traffic'])).toEqual([]);
		// The spec's own example: three words between.
		expect(match('controls one two three traffic', ['controls traffic'])).toEqual([]);
	});

	it('requires the key word words in order', () => {
		expect(match('traffic controls everything', ['controls traffic'])).toEqual([]);
	});

	it('still matches exactly and fuzzily as before', () => {
		expect(match('a protocol that routes packets', ['protocol', 'routes packets'])).toEqual([0, 1]);
		expect(match('uses encrpytion for secrecy', ['encryption'])).toEqual([0]);
	});

	it('still matches whole words only', () => {
		expect(match('to concatenate strings', ['cat'])).toEqual([]);
	});
});
