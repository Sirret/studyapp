import { describe, expect, it } from 'vitest';
import type { ChunkId, TopicId } from '#lib/db/schemas/common.ts';
import type { LearnScreen, LearnTopicView } from '#lib/services/learn-types.ts';
import { LEARN_PAWS_MAX } from '#lib/config/defaults.ts';
import {
	continueLine,
	nextTopic,
	readerOutline,
	sectionProgress,
	stepLabel,
	stepMeta
} from '#lib/ui/learn/learn-nav.ts';

/** SESSION_NOTES C; DESIGN §12 Reader, Topic done: the Learn screen's display rules. */
const c = (id: string) => id as ChunkId;

function read(id: string, title: string | null): LearnScreen {
	return {
		step: 'read',
		chunkId: c(id),
		title,
		text: 'Text',
		tip: null,
		terms: [],
		generated: false,
		session: false
	};
}

const SCREENS: LearnScreen[] = [
	{ step: 'summary', at: 'start', lines: ['Intro'], session: false },
	read('a', 'Layers'),
	{ step: 'questions', chunkId: c('a'), cards: 2, session: true },
	read('b', null),
	{ step: 'questions', chunkId: c('b'), cards: 1, session: true },
	{ step: 'lookBack', chunkId: c('b'), session: true },
	{ step: 'mixedQuiz', cards: 5, session: true },
	{ step: 'summary', at: 'end', lines: ['Recap'], session: false }
];

function topic(id: string, sections: number, readCount: number): LearnTopicView {
	return { id: id as TopicId, name: id, sections, cards: 4, read: readCount, outline: [] };
}

describe('learn-nav', () => {
	it('the reader outline marks earlier sections done and names untitled ones by position', () => {
		expect(readerOutline(SCREENS, 3)).toStrictEqual([
			{ title: 'Layers', state: 'done' },
			{ title: 'Section 2', state: 'current' }
		]);
		expect(readerOutline(SCREENS, 1).map((item) => item.state)).toStrictEqual(['current', 'todo']);
	});

	it('session screens carry a meta; reading and summaries do not', () => {
		expect(SCREENS.map(stepMeta)).toStrictEqual([
			undefined,
			undefined,
			'2 questions',
			undefined,
			'1 question',
			'Look-back',
			'5 questions',
			undefined
		]);
	});

	it('labels the button by the screen it leads into, and the end as finishing', () => {
		expect(stepLabel(SCREENS[2])).toBe('Quick questions');
		expect(stepLabel(SCREENS[5])).toBe('One from earlier');
		expect(stepLabel(undefined)).toBe('Finish the topic');
	});

	it('the next topic is the first later one with unread sections, else the next, else none', () => {
		const topics = [topic('t1', 2, 0), topic('t2', 2, 2), topic('t3', 3, 1)];
		expect(nextTopic(topics, 't1' as TopicId)?.id).toBe('t3');
		const allRead = [topic('t1', 2, 0), topic('t2', 2, 2)];
		expect(nextTopic(allRead, 't1' as TopicId)?.id).toBe('t2');
		expect(nextTopic(topics, 't3' as TopicId)).toBeNull();
	});
});

/** UX_FIX_PASS B7: "Section 2 of 6" plus at most one line of paws; Decisions "UX pass 2d-2 Learn". */
describe('sectionProgress', () => {
	it('a section screen counts as its section; the start as the first', () => {
		expect(SCREENS.map((_s, i) => sectionProgress(SCREENS, i).label)).toStrictEqual([
			'Section 1 of 2',
			'Section 1 of 2',
			'Section 1 of 2',
			'Section 2 of 2',
			'Section 2 of 2',
			'Section 2 of 2',
			'All 2 sections read',
			'All 2 sections read'
		]);
		expect(sectionProgress(SCREENS, 4)).toMatchObject({ at: 1, of: 2, paws: 2, pawAt: 1 });
		expect(sectionProgress(SCREENS, 6)).toMatchObject({ at: 2, paws: 2, pawAt: 2 });
	});

	it('one section, and none', () => {
		const one = [read('a', null), { step: 'mixedQuiz', cards: 2, session: true } as const];
		expect(sectionProgress(one, 1).label).toBe('Section read');
		expect(sectionProgress([], 0)).toMatchObject({ of: 0, paws: 0, pawAt: 0 });
	});

	it(`at most ${LEARN_PAWS_MAX} paws, the current one scaled`, () => {
		const many = Array.from({ length: LEARN_PAWS_MAX * 2 }, (_u, i) => read(`s${i}`, null));
		expect(sectionProgress(many, 0)).toMatchObject({ paws: LEARN_PAWS_MAX, pawAt: 0 });
		expect(sectionProgress(many, LEARN_PAWS_MAX)).toMatchObject({
			label: `Section ${LEARN_PAWS_MAX + 1} of ${LEARN_PAWS_MAX * 2}`,
			pawAt: LEARN_PAWS_MAX / 2
		});
	});
});

describe('continueLine', () => {
	it('names the topic and the section the door landed on', () => {
		expect(continueLine('continue', 'Networks', SCREENS, 0)).toBe('Continue: Networks, section 1');
		expect(continueLine('continue', 'Networks', SCREENS, 3)).toBe('Continue: Networks, section 2');
		expect(continueLine('continue', 'Networks', SCREENS, 6)).toBe('Continue: Networks');
		expect(continueLine('review', 'Networks', SCREENS, 6)).toBe('Review: Networks');
	});
});
