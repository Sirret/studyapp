import { expect, test } from '@playwright/test';
import { expectOneYukiAtMost } from './fit.ts';
import { openLearnCourse } from './learn-course.ts';
import { playOpenSession } from './play-session.ts';

/**
 * Phase 8.6 Learn (SESSION_NOTES C; Decisions log "Phase 8.6 Q2", "Q3", "Q6", "Q7"): from the
 * course page's Learn door, a topic runs summary → meet the terms → read with the tip → questions
 * → … → mixed quiz → summary → topic done, with no session summaries in between, and its sections
 * then count as read on the course page.
 */
test.describe('learn', () => {
	test.use({ reducedMotion: 'reduce', actionTimeout: 10_000 });

	test('a topic runs screen by screen to "Topic done", then its sections count as read', async ({
		page
	}) => {
		test.setTimeout(240_000);
		await openLearnCourse(page);
		await expect(page.locator('[data-topics-read]')).toHaveText('0 of 5 read');
		// The door goes straight to where to continue (UX pass Q14): the first topic, from its start.
		await page.getByRole('link', { name: /Learn/ }).click();
		await page.waitForURL(/step=0&via=continue/);
		await expect(page.locator('[data-learn-continue]')).toHaveText('Continue: Security, section 1');
		await expect(page.locator('[data-learn-summary] li')).toHaveText(['Security keeps data safe.']);

		const seen: string[] = [];
		const screen = page.locator('[data-learn-screen]');
		const done = page.locator('[data-topic-done]');
		for (let guard = 0; guard < 20; guard += 1) {
			await expect(screen.or(done).first()).toBeVisible();
			if (await done.isVisible()) break;
			const step = (await screen.getAttribute('data-learn-screen')) ?? '';
			seen.push(step);
			if (step === 'read') {
				const n = seen.filter((s) => s === 'read').length;
				await expect(page.locator('[data-learn-progress]')).toContainText(`Section ${n} of 2`);
				if (n === 1) await expect(page.getByText('Lock and key.').first()).toBeVisible();
			}
			const meet = page.locator('[data-meet-start]');
			const start = page.locator('[data-learn-start]');
			const before = page.url();
			if (await meet.isVisible()) await meet.click();
			else if (await start.isVisible()) await start.click();
			else await page.locator('[data-learn-next]').click();
			// Every step changes the URL; a session step opens /study and comes straight back.
			await expect.poll(() => page.url()).not.toBe(before);
			if (/\/study\//.test(page.url())) {
				await playOpenSession(page);
				await page.waitForURL(/\/learn\?/);
				await expect(page.locator('[data-session-summary]')).toHaveCount(0);
			}
		}
		expect(seen[0]).toBe('summary');
		expect(seen).toContain('meetTerms');
		expect(seen.filter((s) => s === 'read')).toHaveLength(2);
		expect(seen.at(-1)).toBe('summary');
		await expect(done).toContainText('Security');
		await expect(page.locator('[data-next-topic]')).toContainText('Networks');

		await page.getByRole('link', { name: 'Back to the course' }).click();
		await expect(page.locator('[data-topics-read]')).toHaveText('2 of 5 read');
	});

	test('a Learn question screen keeps the Learn header and goes back to its Learn screen', async ({
		page
	}) => {
		// UX pass 2d-2b (UX_FIX_PASS B7, A5): "Learn · <topic>", a back arrow, one small Yuki.
		test.setTimeout(90_000);
		await openLearnCourse(page);
		await page.getByRole('link', { name: /Learn/ }).click();
		await page.waitForURL(/via=continue/);
		const meet = page.locator('[data-meet-start]');
		const start = page.locator('[data-learn-start]');
		const next = page.locator('[data-learn-next]');
		for (let guard = 0; guard < 6 && !/\/study\//.test(page.url()); guard += 1) {
			await expect(meet.or(start).or(next).first()).toBeVisible();
			const before = page.url();
			if (await meet.isVisible()) await meet.click();
			else if (await start.isVisible()) await start.click();
			else await next.click();
			await expect.poll(() => page.url()).not.toBe(before);
		}
		await page.waitForURL(/\/study\/.*[?&]topic=.+&step=\d+/);
		const step = new URL(page.url()).searchParams.get('step');
		await expect(page.getByRole('heading', { name: 'Learn · Security' })).toBeVisible();
		await expect(page.locator('[data-check]')).toBeVisible();
		await expectOneYukiAtMost(page);

		await page.locator('[data-learn-back]').click();
		await page.waitForURL(new RegExp(`/learn\\?topic=[^&]+&step=${step}$`));
		await expect(page.getByRole('heading', { name: 'Learn · Security' })).toBeVisible();
		await expect(page.locator('[data-learn-screen]')).toBeVisible();
	});

	test('"Change topic" opens a Sheet of the topics; a pick opens that topic', async ({ page }) => {
		test.setTimeout(90_000);
		await openLearnCourse(page);
		await page.getByRole('link', { name: /Learn/ }).click();
		await page.waitForURL(/via=continue/);
		await page.locator('[data-change-topic]').click();
		const sheet = page.getByRole('dialog', { name: 'Change topic' });
		await expect(sheet).toBeVisible();
		await sheet.getByRole('button', { name: /Networks/ }).click();
		await expect(page.getByRole('heading', { name: 'Learn · Networks' })).toBeVisible();
		await expect(sheet).toBeHidden();
		await expect(page.locator('[data-learn-continue]')).toHaveCount(0);
		await expect(page.locator('[data-learn-progress]')).toContainText('Section 1 of 3');
	});

	test('the course page has three doors, no Play (UX pass Q11), and opens Exam prep', async ({
		page
	}) => {
		await openLearnCourse(page);
		const doors = page.getByRole('navigation', { name: 'Study modes' });
		await expect(doors.getByRole('link')).toHaveCount(3);
		await expect(page.getByText(/Play/)).toHaveCount(0);
		await expect(page.getByRole('link', { name: /Learn/ })).toContainText('5 sections to read');
		await page.getByRole('link', { name: /Exam prep/ }).click();
		await expect(page).toHaveURL(/\/exam$/);
		await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
		await expect(page.locator('[data-exam-date]')).toBeVisible();
	});

	test('door counts show their final value from the first paint (UX pass Part E)', async ({
		page
	}) => {
		await openLearnCourse(page);
		const url = page.url();
		await page.addInitScript(() => {
			const seen: string[] = [];
			(window as unknown as { doorTexts: string[] }).doorTexts = seen;
			new MutationObserver(() => {
				const learn = [...document.querySelectorAll('main a')].find((a) =>
					a.textContent?.includes('Learn')
				);
				const text = learn?.textContent?.replace(/\s+/g, ' ').trim();
				if (text && seen.at(-1) !== text) seen.push(text);
			}).observe(document, { subtree: true, childList: true, characterData: true });
		});
		await page.goto(url);
		await expect(page.getByRole('link', { name: /Learn/ })).toContainText('5 sections to read');
		await page.waitForLoadState('networkidle');
		const texts = await page.evaluate(
			() => (window as unknown as { doorTexts: string[] }).doorTexts
		);
		expect(texts).toHaveLength(1);
	});
});
