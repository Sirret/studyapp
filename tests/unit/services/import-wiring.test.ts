import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { add, error } = vi.hoisted(() => ({ add: vi.fn(), error: vi.fn() }));
vi.mock('#lib/services/builtin-courses.ts', () => ({
	addBuiltinCourses: add,
	builtinCourseViews: vi.fn()
}));
// app.ts needs Kit's `$app/env`; the wiring only uses its db and logger.
vi.mock('#lib/services/app.ts', async () => {
	const { createDb } = await import('#lib/db/schema.ts');
	return { db: createDb(`wiring-${crypto.randomUUID()}`), logger: { error, info: vi.fn() } };
});

/** A fresh copy of the wiring module, so its once-per-load promise starts empty. */
async function load(): Promise<typeof import('#lib/services/import-wiring.ts')> {
	vi.resetModules();
	return import('#lib/services/import-wiring.ts');
}

beforeEach(() => {
	add.mockReset();
	error.mockReset();
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('addBuiltinCourses ("Try our courses")', () => {
	it('a second tap while the first runs gets the same promise and adds once', async () => {
		add.mockResolvedValue(['c1']);
		const { addBuiltinCourses } = await load();
		const first = addBuiltinCourses(['web2']);
		const second = addBuiltinCourses(['web2']);
		expect(second).toBe(first);
		expect(await first).toEqual(['c1']);
		expect(add).toHaveBeenCalledTimes(1);
	});

	it('a later tap adds again', async () => {
		add.mockResolvedValue(['c1']);
		const { addBuiltinCourses } = await load();
		await addBuiltinCourses(['web2']);
		await addBuiltinCourses(['sad']);
		expect(add).toHaveBeenCalledTimes(2);
		expect(add.mock.calls[1]?.[2]).toEqual(['sad']);
	});

	it('logs a failure and rethrows it for the sheet to show', async () => {
		add.mockRejectedValue(new Error('boom'));
		const { addBuiltinCourses } = await load();
		await expect(addBuiltinCourses(['sad'])).rejects.toThrow('boom');
		expect(error).toHaveBeenCalledWith('builtin', 'built-in courses not added', {
			error: 'Error: boom'
		});
	});
});
