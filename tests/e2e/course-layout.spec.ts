import { expect, test } from '@playwright/test';
import {
	expectNoSidewaysScroll,
	expectOneYukiAtMost,
	expectSideBySide,
	expectWithinWidth
} from './fit.ts';
import { addOurCourse } from './our-courses.ts';

/**
 * The course page and Exam prep layouts on both viewports (DESIGN §10; UX pass B5, B9): two
 * columns from 1024 px, one below; the cheat sheet in a Sheet that fits.
 */
test.describe('course page layout', { tag: '@both' }, () => {
	test('course page and Exam prep: two columns from 1024 px; the cheat sheet Sheet fits', async ({
		page
	}) => {
		// Adding the 167-card sample, then two screens and a Sheet: longer than the 30 s default.
		test.setTimeout(90_000);
		await page.goto('/');
		await addOurCourse(page);
		await page.waitForURL(/\/course\/[0-9a-f-]+$/, { timeout: 30000 });
		await expect(page.getByRole('region', { name: 'Course map' })).toBeVisible({ timeout: 20_000 });
		const wide = (page.viewportSize()?.width ?? 0) >= 1024;
		// DESIGN §10: doors + topics on the left, the course map on the right (stacked on phones).
		await expectSideBySide(
			page,
			page.getByRole('navigation', { name: 'Study modes' }),
			page.getByRole('region', { name: 'Course map' }),
			wide
		);
		await expectWithinWidth(page, page.locator('[data-open-cheat-sheet]'));
		await expectNoSidewaysScroll(page);
		await page.locator('[data-open-cheat-sheet]').click();
		const sheet = page.getByRole('dialog');
		// It opens at its title, with Close focused and in reach.
		await expect(sheet.getByRole('heading').first()).toBeInViewport();
		await expectWithinWidth(page, sheet.getByRole('heading').first());
		await expect(sheet.locator('[data-close-cheat-sheet]')).toBeFocused();
		await expect(sheet.locator('[data-close-cheat-sheet]')).toBeInViewport();
		await expectWithinWidth(page, sheet.locator('[data-close-cheat-sheet]'));
		const sheetBox = await sheet.boundingBox();
		expect(sheetBox!.x + sheetBox!.width).toBeLessThanOrEqual(
			(page.viewportSize()?.width ?? 0) + 0.5
		);
		await page.keyboard.press('Escape');
		await page.getByRole('link', { name: /Exam prep/ }).click();
		await page.waitForURL(/\/exam$/);
		// This measures the layout, not load time: the 167-card plan can take a while under load.
		await expect(page.locator('#plan')).toBeVisible({ timeout: 20_000 });
		// The plan on the left, the exam date and settings on the right.
		await expectSideBySide(page, page.locator('#plan'), page.locator('[data-exam-date]'), wide);
		await expectWithinWidth(page, page.locator('[data-save-exam]'));
		await expectNoSidewaysScroll(page);
		await expectOneYukiAtMost(page);
	});
});
