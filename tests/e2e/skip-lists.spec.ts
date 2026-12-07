import { expect, test, type Page } from '@playwright/test';
import { readTable } from './idb.ts';

/**
 * Skip, long lists and definition boxes (Decisions log "Skip: leaves the session, no grade, no
 * FSRS change", "Wrong answer: Continue moves on", "Long lists: name N of M; full list optional",
 * "Definition boxes"). The `/dev/session` list harness starts a Learn-like session (one right
 * answer per card) over a 7-item list asked as "name any 4" and a definition with four key words
 * (monitors, controls, traffic, rules); the order of the two cards is the planner's, so each test
 * reads the card on screen from the dev hook.
 */

type Spec = { kind: string; shape: string; cardId: string; items?: string[]; required?: number };

const specOf = (page: Page) =>
	page.evaluate(
		() => (window as unknown as { __snowpackExercise: unknown }).__snowpackExercise
	) as Promise<Spec | null>;
const stepOf = (page: Page) =>
	page.evaluate(() => (window as unknown as { __snowpackStep?: number }).__snowpackStep ?? 0);

async function moved(page: Page, before: number): Promise<void> {
	await expect.poll(() => stepOf(page)).toBeGreaterThan(before);
}

async function start(page: Page): Promise<void> {
	await page.goto('/dev/session');
	await page.locator('button[data-start-lists]').click();
	await page.waitForURL(/\/study\//);
	await expect(page.locator('button[data-check]')).toBeVisible();
}

const summary = (page: Page) => page.locator('[data-session-summary]');

/** The card on screen; a round summary in between is continued (count rounds pause). */
async function nextSpec(page: Page): Promise<Spec | null> {
	const round = page.locator('[data-round-summary]');
	if (await round.isVisible()) {
		const before = await stepOf(page);
		await round.getByRole('button', { name: 'Continue' }).click();
		await moved(page, before);
	}
	return specOf(page);
}

/** Types the given entries into the list's boxes, adding boxes past N as needed. */
async function typeList(page: Page, entries: readonly string[]): Promise<void> {
	for (const [i, entry] of entries.entries()) {
		if ((await page.locator('[data-list-row]').count()) <= i) {
			await page.locator('button[data-list-add]').click();
		}
		await page.locator(`[data-list-row="${i}"]`).fill(entry);
	}
}

/** The definition, typed holding three key words by word form; "rules" ticked by hand. */
async function answerDefinition(page: Page): Promise<void> {
	await page.locator('[data-idea-typed]').fill('It is monitoring and controlling network traffic');
	await page.locator('button[data-idea-next]').click();
	const pre = (i: number) => page.locator(`[data-key-word="${i}"]`);
	for (const i of [0, 1, 2]) await expect(pre(i)).toHaveAttribute('data-pre-ticked', 'true');
	await expect(pre(3)).toHaveAttribute('data-pre-ticked', 'false');
	await pre(3).locator('button').click();
	await expect(page.locator('[data-key-found]')).toContainText('monitors, controls, traffic');
	await expect(page.locator('[data-key-self]')).toContainText('rules');
	await page.locator('button[data-check]').click();
	await expect(page.locator('[data-feedback="correct"]')).toBeVisible();
}

test.describe('skip, long lists and definition boxes', () => {
	test.beforeEach(({ page: _page }, info) => {
		test.skip(info.project.name !== 'mobile', 'Logic e2e runs on the phone viewport');
	});

	test('a 7-item list asks for 4 and marks each box; a definition with one self-tick counts as full', async ({
		page
	}, info) => {
		await start(page);
		const seen: string[] = [];
		while (!(await summary(page).isVisible())) {
			const spec = await nextSpec(page);
			if (!spec) break;
			seen.push(spec.kind);
			const before = await stepOf(page);
			if (spec.kind === 'listN') {
				const items = spec.items ?? [];
				expect(items).toHaveLength(7);
				expect(spec.required).toBe(4);
				await expect(page.locator('[data-list-row]')).toHaveCount(4);
				await typeList(page, [...items.slice(0, 4), 'printer jams']);
				await page.evaluate(() => window.scrollTo(0, 0));
				await page.screenshot({ path: info.outputPath('list-before-check.png') });
				await page.locator('button[data-check]').click();
				await expect(page.locator('[data-feedback="correct"]')).toBeVisible();
				const marks = page.locator('[data-list-mark]');
				await expect(marks).toHaveCount(5);
				for (const i of [0, 1, 2, 3]) {
					await expect(page.locator(`[data-list-box="${i}"] [data-list-mark]`)).toHaveAttribute(
						'data-list-mark',
						'right'
					);
				}
				await expect(page.locator('[data-list-box="4"] [data-list-mark]')).toHaveAttribute(
					'data-list-mark',
					'wrong'
				);
				// The answer: the 3 missing items first, marked ✗, then the 4 named.
				const rows = page.locator('[data-answer-item]');
				await expect(rows).toHaveCount(7);
				for (const i of [0, 1, 2]) await expect(rows.nth(i)).toHaveAttribute('data-named', 'false');
				await expect(rows.nth(0)).toContainText('✗');
				await page.evaluate(() => window.scrollTo(0, 0));
				await page.screenshot({ path: info.outputPath('list-after-check.png') });
				await page
					.locator('[data-list-answer]')
					.evaluate((el) => el.scrollIntoView({ block: 'start' }));
				await page.screenshot({ path: info.outputPath('list-after-check-answer.png') });
			} else {
				expect(spec.kind).toBe('ideaUnit');
				await answerDefinition(page);
			}
			await page.locator('button[data-next]').click();
			await moved(page, before);
		}
		await expect(summary(page)).toBeVisible();
		// Each card once: the definition didn't come back.
		expect([...seen].sort()).toEqual(['ideaUnit', 'listN']);
		const reviews = (await readTable(page, 'events')).filter((e) => e.type === 'review');
		expect(reviews.find((e) => e.kind === 'ideaUnit')).toMatchObject({
			correct: true,
			weight: 'full'
		});
	});

	test('Skip moves on (Undo brings it back; S skips unless typing) and the session can finish', async ({
		page
	}) => {
		await start(page);
		const first = await specOf(page);
		let before = await stepOf(page);
		await page.locator('button[data-skip]').click();
		await moved(page, before);
		await expect(page.locator('[data-toast]')).toContainText('Skipped');
		expect((await specOf(page))?.cardId).not.toBe(first?.cardId);

		before = await stepOf(page);
		await page.locator('[data-toast] button[data-toast-action]').click();
		await moved(page, before);
		expect((await specOf(page))?.cardId).toBe(first?.cardId);

		// Typing an "s" into a field never skips.
		const field = page.locator('[data-list-row="0"], [data-idea-typed]').first();
		await field.focus();
		await page.keyboard.press('s');
		await expect(field).toHaveValue('s');
		expect((await specOf(page))?.cardId).toBe(first?.cardId);
		await field.fill('');

		before = await stepOf(page);
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await page.keyboard.press('s');
		await moved(page, before);
		const other = await specOf(page);
		expect(other?.cardId).not.toBe(first?.cardId);

		// Answer the other card; the session ends with the skipped one counted.
		if (other?.kind === 'ideaUnit') await answerDefinition(page);
		else {
			await typeList(page, (other?.items ?? []).slice(0, 4));
			await page.locator('button[data-check]').click();
		}
		await page.locator('button[data-next]').click();
		await expect(summary(page)).toBeVisible();
		await expect(page.locator('[data-skipped]')).toContainText('1');
		const events = await readTable(page, 'events');
		expect(events.filter((e) => e.type === 'skip')).toHaveLength(2);
		expect(events.filter((e) => e.type === 'review' && e.cardId === first?.cardId)).toHaveLength(0);
	});

	test('a list below N says "3 of 4 needed"; Continue moves on and it comes back once, never a loop', async ({
		page
	}) => {
		await start(page);
		let listShown = 0;
		while (!(await summary(page).isVisible())) {
			const spec = await nextSpec(page);
			if (!spec) break;
			const before = await stepOf(page);
			if (spec.kind === 'listN') {
				listShown += 1;
				const items = spec.items ?? [];
				await typeList(page, [items[0] ?? '', items[1] ?? '', items[2] ?? '', items[0] ?? '']);
				await page.locator('button[data-check]').click();
				await expect(page.locator('[data-feedback="wrong"]')).toContainText('3 of 4 needed');
				await expect(page.locator('[data-list-box="3"] [data-list-mark]')).toHaveAttribute(
					'data-list-mark',
					'duplicate'
				);
				await expect(page.locator('button[data-retry]')).toBeVisible();
				await expect(page.locator('button[data-claim]')).toBeVisible();
			} else await answerDefinition(page);
			await page.locator('button[data-next]').click();
			await moved(page, before);
		}
		await expect(summary(page)).toBeVisible();
		expect(listShown).toBe(2);
	});
});
