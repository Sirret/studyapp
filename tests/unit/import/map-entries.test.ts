import { describe, expect, it } from 'vitest';
import { mapEntries } from '#lib/import/map-entries.ts';
import { parseImport } from '#lib/import/parser.ts';

/** The keys of the `@topic` blocks read as course-map entries (UX pass Part E). */
function entryKeys(text: string): string[] {
	const { blocks } = parseImport(text).document;
	const entries = mapEntries(blocks);
	return blocks.flatMap((b) => (b.kind === 'topic' && entries.has(b) ? [b.key] : []));
}

const MAP = `@map Course
@bigpicture
How it connects.
@topic net Networking | from: Lecture 1
OSI
@topic db Databases | from: Lecture 2
Normalisation
@links
net -> db : apps store data`;

describe('mapEntries', () => {
	it('reads @topic blocks with section lines inside the map as entries', () => {
		expect(entryKeys(`${MAP}\n@end`)).toEqual(['net', 'db']);
	});

	it('a content @topic reopening a listed key ends the map, even with plain lines under it', () => {
		const text = `${MAP}\n@topic net Networking\nPlain summary line.\n@section OSI\n@read\nx\n@end`;
		expect(entryKeys(text)).toEqual(['net', 'db']);
	});

	it('a @topic with lines after content has started is a content topic', () => {
		const text = `${MAP}\n@topic net Networking\n@section OSI\n@read\nx\n@topic sec Security\nsome line\n@fact\nA :: b\n@end`;
		expect(entryKeys(text)).toEqual(['net', 'db']);
	});

	it('without @map no @topic is a map entry', () => {
		expect(entryKeys('@topic a Alpha\nOne\nTwo\n@fact\nA :: b\n@end')).toEqual([]);
	});
});
