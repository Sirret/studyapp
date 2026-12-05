import { expect, test, type Locator, type Page } from '@playwright/test';
import { openLearnCourse } from './learn-course.ts';

/**
 * Layout on both viewports (Decisions log: e2e viewport split). Functional tests run on mobile
 * only; these `@both` tests run on mobile and laptop and check what differs by width: no sideways
 * scroll, and each screen's main action on screen and not cut off.
 */

const REPLY = `@deck Networking
@keyterms
TCP :: Transmission Control Protocol
@fact
UDP :: connectionless delivery [CHECK]
@end`;

/** DESIGN §9: at most one Yuki on screen (the Sidebar's counts). */
async function expectOneYukiAtMost(page: Page): Promise<void> {
	expect(await page.locator('[data-yuki-state]:visible').count()).toBeLessThanOrEqual(1);
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

/** The element is visible and lies inside the window's width (not cut off at either side). */
async function expectWithinWidth(page: Page, target: Locator): Promise<void> {
	await expect(target).toBeVisible();
	const box = await target.boundingBox();
	const width = page.viewportSize()?.width ?? 0;
	expect(box).not.toBeNull();
	expect(box!.x).toBeGreaterThanOrEqual(0);
	expect(box!.x + box!.width).toBeLessThanOrEqual(width + 0.5);
}

/** A course with two cards, opened on its course page. */
async function courseWithCards(page: Page): Promise<void> {
	await page.goto('/import');
	await page.getByLabel('New course').fill('Networks');
	await page.getByRole('button', { name: 'Create course' }).click();
	await expect(page.getByRole('combobox', { name: 'Course' })).toHaveValue(/.+/);
	await page.getByLabel("Paste the chatbot's text").fill(REPLY);
	await page.getByRole('button', { name: 'Check' }).click();
	await page.getByRole('button', { name: 'Add to course' }).click();
	await page.getByRole('link', { name: 'Start studying' }).click();
	await expect(page).toHaveURL(/\/course\/[0-9a-f-]+$/);
}

test.describe('layout', { tag: '@both' }, () => {
	test('Today fits', async ({ page }) => {
		await page.goto('/');
		await expectWithinWidth(
			page,
			page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Import notes' })
		);
		await expectNoSidewaysScroll(page);
	});

	test('Welcome, Settings and the Shelf fit', async ({ page }) => {
		await page.goto('/');
		await expectWithinWidth(page, page.locator('[data-try-our-courses]'));
		await expectNoSidewaysScroll(page);
		await expectOneYukiAtMost(page);
		await page.getByRole('link', { name: 'Settings' }).click();
		await expectWithinWidth(page, page.getByRole('button', { name: 'Word bank' }));
		await expectWithinWidth(page, page.getByRole('button', { name: 'Off' }));
		await expectWithinWidth(page, page.locator('[data-replay-walkthrough]'));
		await expectNoSidewaysScroll(page);
		await expectOneYukiAtMost(page);
		await page.goto('/courses');
		await expect(page.getByText('No courses on the shelf yet.')).toBeVisible();
		await expectNoSidewaysScroll(page);
	});

	test('one main nav: the Sidebar from 1024 px, else the BottomNav (DESIGN §10)', async ({
		page
	}) => {
		await page.goto('/');
		const desktop = (page.viewportSize()?.width ?? 0) >= 1024;
		const nav = page.getByRole('navigation', { name: 'Main' });
		await expect(nav).toHaveCount(1);
		await expect(nav.getByRole('link', { name: 'Den' })).toHaveAttribute('aria-current', 'page');
		const box = await nav.boundingBox();
		const main = await page.getByRole('main').boundingBox();
		expect(box).not.toBeNull();
		expect(main).not.toBeNull();
		// Desktop: a column left of the content. Mobile: a bar along the window's bottom edge.
		if (desktop) expect(box!.x + box!.width).toBeLessThanOrEqual(main!.x);
		else expect(box!.y + box!.height).toBeCloseTo(page.viewportSize()?.height ?? 0, 0);
		await expectNoSidewaysScroll(page);
	});

	test('Import fits, with its preview', async ({ page }) => {
		await page.goto('/import');
		await page.getByLabel('New course').fill('Networks');
		await page.getByRole('button', { name: 'Create course' }).click();
		await page.getByLabel("Paste the chatbot's text").fill(REPLY);
		await page.getByRole('button', { name: 'Check' }).click();
		await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible();
		await expectWithinWidth(page, page.getByRole('button', { name: 'Add to course' }));
		await expectNoSidewaysScroll(page);
	});

	test('Plan fits', async ({ page }) => {
		await page.goto('/planner');
		await expect(page.locator('[aria-label="Your study time"]')).toBeVisible();
		await expectNoSidewaysScroll(page);
	});

	test('the course page and All cards fit', async ({ page }) => {
		await courseWithCards(page);
		await expectWithinWidth(page, page.getByRole('link', { name: 'See all cards' }));
		await expectWithinWidth(page, page.getByRole('button', { name: 'Next' }));
		await expectNoSidewaysScroll(page);
		await expectOneYukiAtMost(page);
		// Home with a course: walkthrough, shelf preview, one Yuki (UX pass 2a).
		await page.goto('/');
		await expectWithinWidth(page, page.locator('[data-walkthrough]'));
		await expectWithinWidth(page, page.locator('[data-all-courses]'));
		await expectNoSidewaysScroll(page);
		await expectOneYukiAtMost(page);
		await page.goBack();
		await page.getByRole('link', { name: 'See all cards' }).click();
		const row = page.getByRole('article', { name: 'UDP' });
		await expect(row).toBeVisible();
		await expectWithinWidth(page, row.getByRole('button', { name: 'Delete' }));
		await row.getByRole('button', { name: 'Edit' }).click();
		await expectWithinWidth(page, page.getByRole('button', { name: 'Save' }));
		await expectNoSidewaysScroll(page);
	});

	test('the course doors, the scope sheet and the Learn reader fit', async ({ page }) => {
		// An import and four screens: longer than the 30 s default on the slow laptop.
		test.setTimeout(90_000);
		await openLearnCourse(page);
		await expectWithinWidth(page, page.getByRole('button', { name: /Play/ }));
		// The "Coming soon" stamp stays inside the Play door (UX fix).
		const play = await page.locator('[data-door-disabled]').boundingBox();
		const stamp = await page.locator('[data-door-disabled] .stamp').first().boundingBox();
		expect(play && stamp).toBeTruthy();
		expect(stamp!.x).toBeGreaterThanOrEqual(play!.x - 1);
		expect(stamp!.x + stamp!.width).toBeLessThanOrEqual(play!.x + play!.width + 1);
		await expectNoSidewaysScroll(page);
		await page.locator('[data-scope-change]').click();
		await expectWithinWidth(page, page.locator('[data-scope-save]'));
		await expectNoSidewaysScroll(page);
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: /Learn/ }).click();
		await page.getByRole('button', { name: /Security/ }).click();
		await page.locator('[data-learn-next]').click();
		await expect(page.locator('[data-learn-screen="meetTerms"]')).toBeVisible();
		await expectWithinWidth(page, page.locator('[data-meet-start]'));
		await expectNoSidewaysScroll(page);
		await page.goto(page.url().replace(/step=\d+/, 'step=2'));
		await expect(page.locator('[data-learn-screen="read"]')).toBeVisible();
		await expectWithinWidth(page, page.locator('[data-learn-next]'));
		await expectNoSidewaysScroll(page);
		// From 1024 px the reader puts the key terms beside the text (UX fix: reader key terms).
		const width = page.viewportSize()?.width ?? 0;
		const side = page.getByRole('complementary', { name: 'Key terms and tip' });
		if (width >= 1024 && (await side.count()) > 0) {
			const text = await page.locator('[data-reader] article').boundingBox();
			const aside = await side.boundingBox();
			expect(aside!.x).toBeGreaterThan(text!.x + text!.width - 1);
		}
	});

	test('Manual mode: the new-course form and the add form fit', async ({ page }) => {
		await page.goto('/course/new');
		await expectWithinWidth(page, page.locator('[data-create-course]'));
		await expectNoSidewaysScroll(page);
		await page.getByLabel('Course name').fill('By hand');
		await page.getByLabel('First topic').fill('One');
		await page.locator('[data-create-course]').click();
		await page.waitForURL(/\/add\?topic=/);
		await page.getByLabel('Definition').fill('A long definition with several words to tick here.');
		await expectWithinWidth(page, page.locator('[data-key-word-ticks]'));
		await expectWithinWidth(page, page.locator('[data-new-section]'));
		await expectWithinWidth(page, page.locator('[data-save-note]'));
		await expectNoSidewaysScroll(page);
	});

	test('the image and diagram editors fit (Phase 6 step 9)', async ({ page }) => {
		test.setTimeout(90_000);
		await page.goto('/course/new');
		await page.getByLabel('Course name').fill('Pictures');
		await page.getByLabel('First topic').fill('One');
		await page.locator('[data-create-course]').click();
		await page.waitForURL(/\/add\?topic=/);
		const add = page.url();
		await page.getByLabel('Card type').selectOption({ label: 'Diagram' });
		await page.getByLabel('Diagram name').fill('Layers');
		await page.locator('[data-diagram-text]').fill('Application\nTransport\nNetwork\nLink');
		await expectWithinWidth(page, page.locator('[data-make-diagram]'));
		await expectNoSidewaysScroll(page);
		await page.locator('[data-make-diagram]').click();
		await page.waitForURL(/\/diagram\//);
		await expectWithinWidth(page, page.locator('[data-figure-save]'));
		await expectNoSidewaysScroll(page);
		await page.goto(add);
		await page.getByLabel('Card type').selectOption({ label: 'Image (hide parts)' });
		const png = await page.evaluate(async () => {
			const canvas = new OffscreenCanvas(1200, 600);
			canvas.getContext('2d')?.fillRect(0, 0, 1200, 600);
			const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
			return [...bytes];
		});
		await page.getByLabel('Choose an image').setInputFiles({
			name: 'wide.png',
			mimeType: 'image/png',
			buffer: Buffer.from(png)
		});
		await page.waitForURL(/\/image\//);
		await expect(page.locator('[data-occlusion-editor] img')).toBeVisible();
		await expectWithinWidth(page, page.locator('[data-occlusion-editor] [data-figure]'));
		await expectWithinWidth(page, page.locator('[data-figure-save]'));
		await expectNoSidewaysScroll(page);
	});

	test('the Practice menu and its flashcard deck fit', async ({ page }) => {
		test.setTimeout(90_000);
		await openLearnCourse(page);
		await page.getByRole('link', { name: /Practice/ }).click();
		await expectWithinWidth(page, page.locator('[data-practice-quiz]'));
		await expectNoSidewaysScroll(page);
		await page.locator('[data-practice-deck]').click();
		await expectWithinWidth(page, page.locator('[data-deck-know]'));
		await expectWithinWidth(page, page.locator('[data-deck-learning]'));
		await expectNoSidewaysScroll(page);
	});

	test('a study session fits, its action in reach', async ({ page }) => {
		await page.goto('/dev/session');
		await page.locator('button[data-start-sample]').click();
		await page.waitForURL(/\/study\//);
		await expectWithinWidth(
			page,
			page.locator('[data-check], [data-next], [data-session-continue]').first()
		);
		await expectNoSidewaysScroll(page);
	});

	test('the style guide (every component) fits', async ({ page }) => {
		await page.goto('/dev/ui');
		await expect(page.getByRole('heading', { name: 'Card list and import fixes' })).toBeVisible();
		await expectNoSidewaysScroll(page);
	});

	/** UX pass step 1 (`docs/UX_FIX_PASS.md` A2, B; DESIGN §7, §10): the new page and control pieces. */
	test('the page layout and control pieces fit; the split grid has two columns from 1024 px', async ({
		page
	}) => {
		await page.goto('/dev/ui');
		const light = (id: string) =>
			page.locator(`[data-guide-section="${id}"] [data-guide-theme="light"]`);
		await expect(light('controls')).toBeVisible();
		// Every row's left and right edges, measured at once (the guide is long; one call is fast).
		const width = page.viewportSize()?.width ?? 0;
		for (const id of ['page', 'controls']) {
			const edges = await light(id)
				.locator('.row .items')
				.evaluateAll((rows) =>
					rows.map((row) => {
						const box = row.getBoundingClientRect();
						return { left: box.left, right: box.right };
					})
				);
			expect(edges.length, id).toBeGreaterThan(0);
			for (const [i, { left, right }] of edges.entries()) {
				expect(left, `${id} row ${i}`).toBeGreaterThanOrEqual(0);
				expect(right, `${id} row ${i}`).toBeLessThanOrEqual(width + 0.5);
			}
		}
		await expectNoSidewaysScroll(page);

		const split = light('page').locator('.grid.split').first();
		const main = await split.locator('[data-column="main"]').boundingBox();
		const side = await split.locator('[data-column="side"]').boundingBox();
		expect(main).not.toBeNull();
		expect(side).not.toBeNull();
		if ((page.viewportSize()?.width ?? 0) >= 1024) {
			expect(side!.x).toBeGreaterThan(main!.x + main!.width - 1);
			expect(Math.abs(side!.y - main!.y)).toBeLessThan(1);
		} else {
			expect(side!.y).toBeGreaterThanOrEqual(main!.y + main!.height - 1);
		}

		// The BookCard's … menu opens inside the window at either width.
		await light('controls')
			.getByRole('button', { name: /More for Operating systems/ })
			.click();
		await expectWithinWidth(
			page,
			page.getByRole('menu', { name: /More for Operating systems/ }).first()
		);
	});
});
