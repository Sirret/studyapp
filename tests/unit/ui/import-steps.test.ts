import { describe, expect, it } from 'vitest';
import type { TopicId } from '../../../src/lib/db/schemas/common.ts';
import type { Topic } from '../../../src/lib/db/schemas/course.ts';
import {
	backTarget,
	canContinue,
	choiceFor,
	choiceFrom,
	choiceOptions,
	choiceValue,
	doneKind,
	filterCourses,
	IMPORT_STEPS,
	NEW_TOPIC,
	STEP,
	topicsToChoose,
	type ImportStepState
} from '../../../src/lib/ui/import-screen/import-steps.ts';

const topic = (id: string, name: string) => ({ id: id as TopicId, name }) as Topic;
const nets = topic('t-1', 'Networking');
const osi = topic('t-2', 'OSI model');

const fresh: ImportStepState = {
	courseReady: false,
	hasText: false,
	hasPreview: false,
	added: false
};

describe('import steps (UX_FIX_PASS B6)', () => {
	it('has the five steps in order', () => {
		expect(IMPORT_STEPS).toEqual(['Course', 'Get the prompt', 'Paste the reply', 'Check', 'Done']);
		expect(IMPORT_STEPS[STEP.check]).toBe('Check');
	});

	it('needs a course to leave step 1, text to check, a preview to add', () => {
		expect(canContinue(STEP.course, fresh)).toBe(false);
		expect(canContinue(STEP.course, { ...fresh, courseReady: true })).toBe(true);
		expect(canContinue(STEP.prompt, fresh)).toBe(true);
		expect(canContinue(STEP.paste, { ...fresh, courseReady: true })).toBe(false);
		expect(canContinue(STEP.paste, { ...fresh, courseReady: true, hasText: true })).toBe(true);
		expect(canContinue(STEP.check, { ...fresh, hasPreview: true })).toBe(true);
		expect(canContinue(STEP.done, { ...fresh, added: true })).toBe(false);
	});

	it('going back to Check with nothing checked opens Paste the reply', () => {
		expect(backTarget(STEP.check, fresh)).toBe(STEP.paste);
		expect(backTarget(STEP.check, { ...fresh, hasPreview: true })).toBe(STEP.check);
		expect(backTarget(STEP.course, { ...fresh, added: true })).toBe(STEP.course);
		expect(backTarget(STEP.done, fresh)).toBe(STEP.paste);
		expect(backTarget(STEP.done, { ...fresh, added: true })).toBe(STEP.done);
	});

	it('Done offers Start studying after @end, else Paste the next reply', () => {
		expect(doneKind('complete')).toBe('ended');
		expect(doneKind('stopped')).toBe('stopped');
		expect(doneKind('cut')).toBe('stopped');
	});
});

describe('topic choice on re-import (Decisions "UX pass Q7")', () => {
	it('offers no radios for a new topic', () => {
		expect(choiceOptions({ matches: [] })).toEqual([]);
	});

	it('offers each match, then Keep as a new topic', () => {
		expect(choiceOptions({ matches: [nets, osi] })).toEqual([
			{ value: 't-1', label: 'Update Networking' },
			{ value: 't-2', label: 'Update OSI model' },
			{ value: NEW_TOPIC, label: 'Keep as a new topic' }
		]);
	});

	it('preselects the only match, a new topic for none, nothing for several', () => {
		const none = new Map();
		expect(choiceFor({ name: 'A', matches: [nets] }, none)).toEqual({
			kind: 'update',
			topicId: 't-1'
		});
		expect(choiceFor({ name: 'A', matches: [] }, none)).toEqual({ kind: 'new' });
		expect(choiceFor({ name: 'A', matches: [nets, osi] }, none)).toBeUndefined();
	});

	it("the student's pick wins over the preselection", () => {
		const choices = new Map([['A', { kind: 'new' } as const]]);
		expect(choiceFor({ name: 'A', matches: [nets] }, choices)).toEqual({ kind: 'new' });
	});

	it('Add waits while a topic with several matches has no pick', () => {
		const topics = [
			{ name: 'A', matches: [nets, osi] },
			{ name: 'B', matches: [nets] },
			{ name: 'C', matches: [] }
		];
		expect(topicsToChoose(topics, new Map())).toEqual(['A']);
		const picked = new Map([['A', choiceFrom('t-2')]]);
		expect(topicsToChoose(topics, picked)).toEqual([]);
	});

	it('round-trips radio values', () => {
		expect(choiceValue(undefined)).toBe('');
		expect(choiceValue({ kind: 'new' })).toBe(NEW_TOPIC);
		expect(choiceValue({ kind: 'update', topicId: 't-2' as TopicId })).toBe('t-2');
		expect(choiceFrom(NEW_TOPIC)).toEqual({ kind: 'new' });
		expect(choiceFrom('t-2')).toEqual({ kind: 'update', topicId: 't-2' });
	});
});

describe('course step search', () => {
	const courses = [
		{ id: 'c-1', name: 'Réseaux' },
		{ id: 'c-2', name: 'Databases' },
		{ id: 'c-3', name: 'Operating systems' }
	];

	it('keeps the recent-first order and lists all when blank', () => {
		expect(filterCourses(courses, '  ', '')).toEqual(courses);
	});

	it('ignores case and accents', () => {
		expect(filterCourses(courses, 'reseau', '').map((c) => c.id)).toEqual(['c-1']);
		expect(filterCourses(courses, 'DATA', '').map((c) => c.id)).toEqual(['c-2']);
	});

	it('keeps the picked course listed', () => {
		expect(filterCourses(courses, 'data', 'c-3').map((c) => c.id)).toEqual(['c-2', 'c-3']);
	});
});
