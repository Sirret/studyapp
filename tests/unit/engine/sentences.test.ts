import { describe, expect, it } from 'vitest';
import { splitSentences } from '#lib/engine/paragraphs.ts';

const lines = (text: string): string[] => splitSentences(text).result;

/** @see UX_FIX_PASS B7; Decisions log "UX pass 2d-2 Learn" */
describe('splitSentences', () => {
	it('puts each sentence on its own line', () => {
		expect(
			lines('Networks move data. Routers pick the path! Why layers? To split the work.')
		).toStrictEqual([
			'Networks move data.',
			'Routers pick the path!',
			'Why layers?',
			'To split the work.'
		]);
	});

	it("keeps the text's own line breaks and drops blank lines", () => {
		expect(lines('First idea\n\n  Second idea. Third one.  \n')).toStrictEqual([
			'First idea',
			'Second idea.',
			'Third one.'
		]);
	});

	it('never breaks after an abbreviation, an initial or inside a decimal', () => {
		expect(lines('Use a key, e.g. AES. Version 3.5 is out. J. Smith wrote it.')).toStrictEqual([
			'Use a key, e.g. AES.',
			'Version 3.5 is out.',
			'J. Smith wrote it.'
		]);
	});

	it('needs a capital, digit or opening quote after the stop', () => {
		expect(lines('Ends here. and goes on. "Quoted" next.')).toStrictEqual([
			'Ends here. and goes on.',
			'"Quoted" next.'
		]);
	});

	it('blank text has no lines; the trace counts them', () => {
		expect(splitSentences('  \n ')).toStrictEqual({
			result: [],
			trace: [{ rule: 'sentences', lines: 0, sentences: 0 }]
		});
		expect(splitSentences('One. Two.').trace).toStrictEqual([
			{ rule: 'sentences', lines: 1, sentences: 2 }
		]);
	});
});
