import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CourseMap } from '#lib/db/schemas/course.ts';
import { readKeyWords } from '#lib/import/key-words.ts';
import { lectureNumber, normalizeFrom, sharesLecture } from '#lib/import/lectures.ts';
import {
	BASE_PROMPT,
	GOAL_BLOCKS,
	IMAGES_TIP,
	OWN_NOTES_LINE,
	VISIBLE_GOALS,
	buildPrompt,
	promptGoal,
	resumePrompt
} from '#lib/import/prompt-v2.ts';

/** @see docs/PROMPTS.md §3 FORMAT, §7 */
describe('normalizeFrom', () => {
	it('keeps "Lecture I, Lecture V" as two lectures', () => {
		expect(normalizeFrom('Lecture I, Lecture V')).toEqual(['Lecture I', 'Lecture V']);
	});

	it('writes bare "I, V" the same way as "Lecture I, Lecture V"', () => {
		expect(normalizeFrom('I, V')).toEqual(normalizeFrom('Lecture I, Lecture V'));
		expect(normalizeFrom('3')).toEqual(['Lecture 3']);
	});

	it('ignores case, so "lecture v" is "Lecture V"', () => {
		expect(normalizeFrom('lecture v')).toEqual(['Lecture V']);
	});

	it('drops empty parts and gives nothing for empty text', () => {
		expect(normalizeFrom('I,, ,V')).toEqual(['Lecture I', 'Lecture V']);
		expect(normalizeFrom('')).toEqual([]);
	});
});

describe('sharesLecture', () => {
	it('is true when two topics have a lecture in common', () => {
		expect(sharesLecture(['Lecture I', 'Lecture V'], ['Lecture V', 'Lecture X'])).toBe(true);
	});

	it('is false for disjoint lectures and for empty lists', () => {
		expect(sharesLecture(['Lecture I'], ['Lecture II'])).toBe(false);
		expect(sharesLecture([], ['Lecture I'])).toBe(false);
		expect(sharesLecture([], [])).toBe(false);
	});
});

/** @see docs/PROMPTS.md §3 (CARD RULES), §7 */
describe('readKeyWords', () => {
	it('strips the asterisks for display and keeps the phrases in order', () => {
		expect(readKeyWords('the exchange of *data* over a *communication medium*')).toEqual({
			text: 'the exchange of data over a communication medium',
			keyWords: ['data', 'communication medium'],
			list: false
		});
	});

	it('leaves a definition with no stars alone', () => {
		expect(readKeyWords('plain text')).toEqual({ text: 'plain text', keyWords: [], list: false });
	});

	it('spots a definition that is only a starred list', () => {
		const reading = readKeyWords('*malware*, *phishing*, *DoS*');
		expect(reading).toMatchObject({ text: 'malware, phishing, DoS', list: true });
		expect(reading.keyWords).toEqual(['malware', 'phishing', 'DoS']);
		expect(readKeyWords('*a*, *b* and *c*').list).toBe(true);
	});

	it('is not a list when words sit around the starred items or there is only one', () => {
		expect(readKeyWords('types such as *a*, *b*').list).toBe(false);
		expect(readKeyWords('*a*').list).toBe(false);
	});
});

const docs = readFileSync('docs/PROMPTS.md', 'utf8');
const fenced = [...docs.matchAll(/^```\n([\s\S]*?)\n```$/gm)].map((match) => match[1] ?? '');
const MATERIAL = 'Here is my material:';

const map: CourseMap = {
	bigpicture: ['A leads to B.'],
	habit: ['Which layer?'],
	topics: [{ key: 'osi', title: 'The OSI Model', from: ['Lecture I'], sections: ['Layers'] }],
	links: [],
	missing: []
};

/** @see docs/PROMPTS.md §3 and §4 */
describe('prompt-v2', () => {
	it('has BASE word for word from PROMPTS §3', () => {
		expect(BASE_PROMPT).toBe(fenced[0]);
	});

	/** BUILD_PLAN §10 row 8.5 prompt rule; starred list facts stay (SESSION_NOTES D4). */
	it('turns answers of 3 or more items into starred lists, sequences or separate cards', () => {
		expect(BASE_PROMPT).toContain('An answer of 3 or more items is never a plain comma list');
		expect(BASE_PROMPT).toContain(
			'a @sequence when the items\n  have an order, or else one card per item'
		);
	});

	/** Decisions log "Phase 6 step 6" (prompt gaps from the Phase 5 row). */
	it('tells the chatbot the diagram and image lines, with the exact file names', () => {
		for (const line of [
			'@diagram stack <name>',
			'@diagram flow <name>',
			'source: <image file name>',
			'@occlusion <image file name>',
			'box: <a label you can see in the picture, one per line>',
			'Use those exact names in\n  @occlusion and source: lines; never invent an image.',
			'"image <file name>: not placed"'
		]) {
			expect(BASE_PROMPT).toContain(line);
		}
	});

	it('shows the images tip from PROMPTS §2 on the intake screen', () => {
		expect(readFileSync('docs/PROMPTS.md', 'utf8')).toContain(IMAGES_TIP);
	});

	it('has each GOAL block word for word from PROMPTS §4', () => {
		expect(GOAL_BLOCKS.learn).toBe(fenced.find((block) => block.startsWith('GOAL: learn')));
		expect(GOAL_BLOCKS.study).toBe(fenced.find((block) => block.startsWith('GOAL: I already')));
		expect(GOAL_BLOCKS.cram).toBe(fenced.find((block) => block.startsWith('GOAL: the exam')));
	});

	it('builds BASE, then only the chosen GOAL block, ending with the material line', () => {
		const prompt = buildPrompt({ goal: 'cram', ownNotes: false });
		expect(prompt.startsWith(BASE_PROMPT)).toBe(true);
		expect(prompt).toContain(GOAL_BLOCKS.cram);
		expect(prompt).not.toContain(GOAL_BLOCKS.learn);
		expect(prompt).not.toContain(GOAL_BLOCKS.study);
		expect(prompt.trimEnd().endsWith(MATERIAL)).toBe(true);
	});

	it('includes a syllabus only when one is given', () => {
		expect(buildPrompt({ goal: 'learn', ownNotes: false, syllabus: 'exam focus: TCP' })).toContain(
			'exam focus: TCP'
		);
		expect(buildPrompt({ goal: 'learn', ownNotes: false, syllabus: '  ' })).toBe(
			buildPrompt({ goal: 'learn', ownNotes: false })
		);
	});

	it('uses the Just study block and says so for the student’s own notes', () => {
		for (const goal of ['learn', 'cram'] as const) {
			const prompt = buildPrompt({ goal, ownNotes: true });
			expect(prompt).toContain(GOAL_BLOCKS.study);
			expect(prompt).not.toContain(GOAL_BLOCKS[goal]);
			expect(prompt).toContain(OWN_NOTES_LINE);
		}
		expect(buildPrompt({ goal: 'learn', ownNotes: false })).not.toContain("I'm giving you");
	});

	it('shows only Learn it and Cram; own notes turn the goal into study', () => {
		expect(VISIBLE_GOALS.map((goal) => goal.value)).toEqual(['learn', 'cram']);
		expect(promptGoal({ goal: 'cram', ownNotes: false })).toBe('cram');
		expect(promptGoal({ goal: 'cram', ownNotes: true })).toBe('study');
	});

	it('builds a resume prompt with the map, done topics, where to start, BASE and GOAL', () => {
		const prompt = resumePrompt({
			map,
			done: ['signals'],
			next: { topicKey: 'osi', section: 'Layers' },
			goal: 'cram'
		});
		for (const part of ['signals', 'osi', 'Layers', 'The OSI Model', BASE_PROMPT, GOAL_BLOCKS.cram])
			expect(prompt).toContain(part);
		expect(prompt).not.toContain(GOAL_BLOCKS.learn);
		expect(prompt.trimEnd().endsWith(MATERIAL)).toBe(true);
	});
});

describe('lecture numbers with leading zeros', () => {
	// Decisions log "UX pass 2e import": digits are read by value.
	it('reads "Lecture 01" as 1 and matches "Lecture I"', () => {
		expect(lectureNumber('Lecture 01')).toBe(1);
		expect(sharesLecture(['Lecture 01'], ['Lecture I'])).toBe(true);
	});
});
