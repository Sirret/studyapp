import { afterEach, describe, expect, it } from 'vitest';
import type { CourseId, TopicId } from '#lib/db/schemas/common.ts';
import { LearnService } from '#lib/services/learn-service.ts';
import { LEARN_COURSE_TEXT, outline } from './learn-fixtures.ts';
import { studyStack, type StudyStack } from './study-fixtures.ts';

let env: StudyStack | undefined;
afterEach(async () => {
	await env?.db.delete();
	env = undefined;
});

/** UX_FIX_PASS B7: the question screen keeps the Learn header ("Learn · <topic>"). */
describe('LearnService.topicName', () => {
	it("gives the topic's name, and null for a missing, deleted or other course's topic", async () => {
		env = await studyStack(LEARN_COURSE_TEXT);
		const learn = new LearnService({
			repos: env.repos,
			events: env.events,
			kv: env.kv,
			study: env.study,
			logger: env.logger
		});
		const { topics } = await outline(env);
		const [sec, net] = topics;
		if (!sec || !net) throw new Error('fixture');

		expect(await learn.topicName(env.courseId, sec.id)).toBe('Security');
		expect(await learn.topicName(env.courseId, crypto.randomUUID() as TopicId)).toBeNull();
		expect(await learn.topicName(crypto.randomUUID() as CourseId, sec.id)).toBeNull();
		await env.repos.topics.softDelete(net.id);
		expect(await learn.topicName(env.courseId, net.id)).toBeNull();
	});
});
