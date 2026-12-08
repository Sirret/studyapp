import { describe, expect, it } from 'vitest';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import type { LearnCard } from '#lib/engine/learn-flow.ts';
import { readSections } from '#lib/services/learn-material.ts';
import {
	cardId,
	chunkId,
	DEVICE_A,
	eventId,
	makeReview,
	noteId,
	SESSION,
	T1,
	topicId
} from '../engine/fixtures.ts';

/** @see Decisions log "Skip": `readSections` counts an acquisition skip like an answer. */

const learnCard = (n: number, chunk: number): LearnCard => ({
	id: cardId(n),
	noteId: noteId(n),
	topicId: topicId(1),
	chunkId: chunkId(chunk),
	kind: 'cloze',
	lastCorrect: null,
	lastSeenAt: null
});

const skipEvent = (n: number, mode: 'acquisition' | 'longterm' | 'practice'): StudyEvent => ({
	id: eventId(n + 100),
	ts: T1,
	deviceId: DEVICE_A,
	seq: n,
	type: 'skip',
	cardId: cardId(n),
	sessionId: SESSION,
	mode
});

describe('readSections with skip events', () => {
	const cards = [learnCard(1, 1), learnCard(2, 2)];

	it('marks the section of a card skipped in acquisition mode as read', () => {
		expect(readSections(cards, [skipEvent(1, 'acquisition')])).toEqual(new Set([chunkId(1)]));
	});

	it('does not mark a section for a skip in another mode', () => {
		expect(readSections(cards, [skipEvent(1, 'longterm'), skipEvent(2, 'practice')])).toEqual(
			new Set()
		);
	});

	it('still counts an acquisition review, and both together', () => {
		const review = makeReview({ cardId: cardId(2), mode: 'acquisition' });
		const read = readSections(cards, [skipEvent(1, 'acquisition'), review]);
		expect(read).toEqual(new Set([chunkId(1), chunkId(2)]));
	});

	it('ignores a skip of a card that is not in the list', () => {
		expect(readSections(cards, [skipEvent(9, 'acquisition')])).toEqual(new Set());
	});
});
