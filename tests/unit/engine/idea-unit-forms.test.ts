import { describe, expect, it } from 'vitest';
import { matchKeyWords } from '#lib/engine/idea-unit.ts';

/** Decisions log "Definition boxes": word forms whose stem doubles its last consonant. */
const match = (typed: string, keys: string[]) => matchKeyWords(typed, keys).result;

describe('matchKeyWords: doubled final consonants', () => {
	it('"controlling" holds "controls", "stopped" holds "stops", "running" holds "runs"', () => {
		expect(match('controlling network traffic', ['controls'])).toEqual([0]);
		expect(match('it stopped the attack', ['stops'])).toEqual([0]);
		expect(match('it keeps running', ['runs'])).toEqual([0]);
	});

	it('the e2e definition: three key words found by form, "rules" left for the student', () => {
		const keys = ['monitors', 'controls', 'traffic', 'rules'];
		expect(match('It is monitoring and controlling network traffic', keys)).toEqual([0, 1, 2]);
	});

	it('a different word that only shares a prefix does not match', () => {
		expect(match('it controls traffic', ['contrast'])).toEqual([]);
	});
});
