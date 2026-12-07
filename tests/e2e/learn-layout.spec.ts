import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, expectWithinWidth } from './fit.ts';
import { openLearnCourse } from './learn-course.ts';

/**
 * The Learn reader's columns by breakpoint (DESIGN §10 Reader; UX pass B7), at sizes this spec
 * sets itself (Decisions log "UX pass Q12"): a phone has one column with the tip above the next
 * button; from 1024 px the text and the key terms + tip side by side, the outline in a "Sections"
 * Sheet; from 1280 px three columns, the outline on the left.
 */
test.describe('learn reader layout', () => {
	test.use({ reducedMotion: 'reduce', actionTimeout: 10_000 });

	/** Opens the first reading of the Learn course (Security · Crypto). */
	async function openReading(page: Page): Promise<void> {
		await openLearnCourse(page);
		await page.getByRole('link', { name: /Learn/ }).click();
		await page.waitForURL(/step=0&via=continue/);
		await page.goto(page.url().replace(/step=\d+/, 'step=2'));
		await expect(page.locator('[data-learn-screen="read"]')).toBeVisible();
	}

	const box = async (page: Page, selector: string) => {
		const found = await page.locator(selector).first().boundingBox();
		if (!found) throw new Error(`${selector} not on screen`);
		return found;
	};

	test('phone, desktop and wide: the reader columns and where the tip sits', async ({ page }) => {
		// An import and three sizes of one screen: longer than the 30 s default on the slow laptop.
		test.setTimeout(90_000);
		await openReading(page);

		// Phone: one column, the tip above the next button, no side column and no outline.
		await page.setViewportSize({ width: 360, height: 740 });
		const tip = await box(page, '[data-reader-tip]');
		const next = await box(page, '[data-learn-next]');
		expect(tip.y + tip.height).toBeLessThanOrEqual(next.y);
		await expect(page.getByRole('complementary', { name: 'Key terms and tip' })).toBeHidden();
		await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
		await expect(page.locator('[data-learn-progress]')).toContainText('Section 1 of 2');
		await expectWithinWidth(page, page.locator('[data-learn-next]'));
		await expectNoSidewaysScroll(page);

		// Desktop below 1280: text + side column; the outline opens in a Sheet.
		await page.setViewportSize({ width: 1100, height: 800 });
		const side = page.getByRole('complementary', { name: 'Key terms and tip' });
		await expect(side).toBeVisible();
		await expect(page.locator('[data-reader-tip]')).toBeHidden();
		const text = await box(page, '[data-reader] article');
		expect((await side.boundingBox())!.x).toBeGreaterThan(text.x + text.width - 1);
		await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
		await page.locator('[data-reader-sections]').click();
		const sheet = page.getByRole('dialog', { name: 'Sections' });
		await expect(sheet.locator('li[aria-current="step"]')).toHaveText('Crypto');
		await page.keyboard.press('Escape');
		await expect(sheet).toBeHidden();
		await expectNoSidewaysScroll(page);

		// Wide: outline | text | key terms + tip.
		await page.setViewportSize({ width: 1366, height: 768 });
		const outline = page.getByRole('navigation', { name: 'Sections' });
		await expect(outline).toBeVisible();
		await expect(page.locator('[data-reader-sections]')).toBeHidden();
		const left = (await outline.boundingBox())!;
		const middle = await box(page, '[data-reader] article');
		const right = (await side.boundingBox())!;
		expect(middle.x).toBeGreaterThan(left.x + left.width - 1);
		expect(right.x).toBeGreaterThan(middle.x + middle.width - 1);
		await expectNoSidewaysScroll(page);
	});
});
