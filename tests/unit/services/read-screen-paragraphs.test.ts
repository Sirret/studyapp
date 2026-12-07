import { describe, expect, it } from 'vitest';
import type { ChunkId, TopicId } from '#lib/db/schemas/common.ts';
import type { Chunk, Topic } from '#lib/db/schemas/course.ts';
import { screenOf, type ScreenSource } from '#lib/services/learn-material.ts';
import { paragraphsOf } from '#lib/ui/reader/mark-terms.ts';

/** The read screen splits long paragraphs for the Reader (Decisions "UX pass 2d paragraphs"). */
const TOPIC = 't' as TopicId;
const CHUNK = 'c' as ChunkId;
const sentence = (n: number) => `Word${n} ${'word '.repeat(8)}end.`;
const tenWordSentences = (count: number) =>
	Array.from({ length: count }, (_, i) => sentence(i)).join(' ');

const readText = (text: string) => {
	const chunk = { id: CHUNK, topicId: TOPIC, text, title: 'S', source: 'notes' } as Chunk;
	const source: ScreenSource = {
		topic: { id: TOPIC } as Topic,
		chunks: new Map([[CHUNK, chunk]]),
		notes: new Map(),
		cards: []
	};
	const screen = screenOf(source, { step: 'read', chunkId: CHUNK });
	if (screen.step !== 'read') throw new Error('expected a read screen');
	return screen.text;
};

describe('read screen paragraphs', () => {
	it('gives the Reader a long single paragraph as paragraphs of about 60 words', () => {
		const parts = paragraphsOf(readText(tenWordSentences(13)));
		expect(parts.map((p) => p.split(/\s+/u).length)).toEqual([60, 70]);
	});

	it('keeps blank-line paragraphs and short text as written', () => {
		const written = `${tenWordSentences(9)}\n\nSecond.`;
		expect(readText(written)).toBe(written);
		expect(readText('Short text.')).toBe('Short text.');
	});
});
