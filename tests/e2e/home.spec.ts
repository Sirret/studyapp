import { expect, test, type Page } from '@playwright/test';
import { openLearnCourse } from './learn-course.ts';
import { playOpenSession } from './play-session.ts';
import { addOurCourse } from './our-courses.ts';

/** Steps through the Security topic in Learn until one session step has been answered. */
async function answerOneLearnStep(page: Page): Promise<void> {
	// The door lands on Security, the first topic, from its start (UX pass Q14).
	await page.getByRole('link', { name: /Learn/ }).click();
	await page.waitForURL(/via=continue/);
	for (let guard = 0; guard < 10; guard += 1) {
		await expect(page.locator('[data-learn-screen]')).toBeVisible();
		const meet = page.locator('[data-meet-start]');
		const start = page.locator('[data-learn-start]');
		const before = page.url();
		if (await meet.isVisible()) await meet.click();
		else if (await start.isVisible()) await start.click();
		else await page.locator('[data-learn-next]').click();
		await expect.poll(() => page.url()).not.toBe(before);
		if (/\/study\//.test(page.url())) {
			await playOpenSession(page);
			await page.waitForURL(/\/learn\?/);
			return;
		}
	}
	throw new Error('no session step in the Security topic');
}

/**
 * Phase 8.6 step 10 (SESSION_NOTES §K; Decisions log "Phase 8.6 Q17"): Welcome whenever there are
 * no courses, with its three ways in; the returning Home continues where the student left off.
 */
test.describe('home', () => {
	test.use({ reducedMotion: 'reduce', actionTimeout: 10_000 });

	test('Welcome: Yuki, how it works, Try our courses first, then lectures and by hand', async ({
		page
	}) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Welcome.' })).toBeVisible();
		await expect(page.getByRole('region', { name: 'How it works' }).locator('li')).toHaveCount(3);
		const actions = page
			.getByRole('main')
			.locator('button, a')
			.filter({ hasText: /Try our courses|Bring my lectures|Make cards by hand/ });
		await expect(actions).toHaveText([
			/Try our courses/,
			/Bring my lectures/,
			/Make cards by hand/
		]);
		// No streak copy anywhere (SESSION_NOTES §K).
		await expect(page.getByText(/streak/i)).toHaveCount(0);
		await page.getByRole('link', { name: 'Bring my lectures' }).click();
		await expect(page).toHaveURL(/\/import$/);
	});

	test('after a Learn step, Home continues that topic; the Shelf lists the course', async ({
		page
	}) => {
		test.setTimeout(180_000);
		await openLearnCourse(page);
		await answerOneLearnStep(page);

		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
		await expect(page.locator('[data-left-off="Security"]')).toBeVisible();
		await expect(page.getByRole('region', { name: 'Where you left off' })).toContainText(
			'Security and Networks · Learn'
		);
		await expect(page.locator('[data-shelf-course="Security and Networks"]')).toContainText(
			'2 topics'
		);
		await expect(page.getByText(/streak/i)).toHaveCount(0);

		await page.locator('[data-continue]').click();
		await expect(page).toHaveURL(/\/learn\?topic=/);
		await expect(page.locator('[data-learn-screen]')).toBeVisible();

		await page.goto('/');
		await page
			.getByRole('navigation', { name: 'Main' })
			.getByRole('link', { name: 'Shelf' })
			.click();
		await expect(page).toHaveURL(/\/courses$/);
		await expect(page.locator('[data-reading="Security and Networks"]')).toContainText(
			/2 topics · \d of 5 read/
		);
	});

	/** UX pass 2a (UX_FIX_PASS B2, B11; Decisions log "UX pass Q9", "UX pass 2a walkthrough"). */
	test('the walkthrough: Welcome is step 1; one step at a time; Done ends it; Settings replays it', async ({
		page
	}) => {
		test.setTimeout(120_000);
		const card = page.locator('[data-walkthrough]');
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Welcome.' })).toBeVisible();
		await expect(card).toHaveCount(0);

		// Adding the sample from Try our courses is step 1; opening its course page is step 2: the card asks for the exam date.
		await addOurCourse(page);
		await expect(page).toHaveURL(/\/course\/[0-9a-f-]+$/);
		await expect(card).toContainText('Step 3 of 4');
		await expect(card).toContainText('Exam prep');
		await card.getByRole('button', { name: 'Next' }).click();
		await expect(card).toContainText('Step 4 of 4');

		// Home shows the same step; the last step has Done and no Skip.
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
		await expect(card).toContainText('Step 4 of 4');
		await expect(card.getByRole('button', { name: 'Skip' })).toHaveCount(0);
		await expect(page.locator('[data-yuki-state]:visible')).toHaveCount(1);
		await card.getByRole('button', { name: 'Done' }).click();
		await expect(card).toHaveCount(0);
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
		await expect(page.locator('[data-shelf-course]')).toHaveCount(1);
		await expect(card).toHaveCount(0);

		// Settings replays it from step 1, moved only by Next and Skip.
		await page.goto('/settings');
		await page.locator('[data-replay-walkthrough]').click();
		await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
		await expect(card).toContainText('Step 1 of 4');
		await card.getByRole('button', { name: 'Next' }).click();
		await expect(card).toContainText('Step 2 of 4');
		await card.getByRole('button', { name: 'Skip' }).click();
		await expect(card).toHaveCount(0);
	});

	/** UX pass 2a at the spec's sizes (UX_FIX_PASS A2, B1, B3; Decisions log "UX pass Q12"). */
	test('Welcome keeps Try our courses in view at 390×844; Home fits 1440×900 in two columns', async ({
		page
	}) => {
		test.setTimeout(180_000);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto('/');
		await expect(page.locator('[data-try-our-courses]')).toBeInViewport({ ratio: 1 });

		await page.setViewportSize({ width: 1440, height: 900 });
		await page.goto('/dev/seed');
		await page.locator('[data-seed-rich]').click();
		await expect(page.locator('[data-seed-status]')).toHaveText(/^Done: 6 courses/, {
			timeout: 90_000
		});
		await page.goto('/');
		await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
		await expect(page.locator('[data-shelf-course]')).toHaveCount(6);
		const main = await page.locator('[data-column="main"]').boundingBox();
		const side = await page.locator('[data-column="side"]').boundingBox();
		expect(side!.x).toBeGreaterThan(main!.x + main!.width - 1);
		expect(Math.abs(side!.y - main!.y)).toBeLessThan(1);
		const height = await page.evaluate(() => document.documentElement.scrollHeight);
		expect(height).toBeLessThanOrEqual(900);
		await expect(page.locator('[data-yuki-state]:visible')).toHaveCount(1);
	});
});
