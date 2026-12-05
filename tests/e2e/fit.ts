import { expect, type Locator, type Page } from '@playwright/test';

/** Fit checks shared by the `@both` layout specs (Decisions log: e2e viewport split). */

/** DESIGN §9: at most one Yuki on screen (the Sidebar's counts). */
export async function expectOneYukiAtMost(page: Page): Promise<void> {
	expect(await page.locator('[data-yuki-state]:visible').count()).toBeLessThanOrEqual(1);
}

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

/** The element is visible and lies inside the window's width (not cut off at either side). */
export async function expectWithinWidth(page: Page, target: Locator): Promise<void> {
	await expect(target).toBeVisible();
	const box = await target.boundingBox();
	const width = page.viewportSize()?.width ?? 0;
	expect(box).not.toBeNull();
	expect(box!.x).toBeGreaterThanOrEqual(0);
	expect(box!.x + box!.width).toBeLessThanOrEqual(width + 0.5);
}

/** From 1024 px `side` is in a column right of `main`; below, it is under it (PageGrid split). */
export async function expectSideBySide(
	page: Page,
	main: Locator,
	side: Locator,
	wide: boolean
): Promise<void> {
	await expect(main).toBeVisible();
	await expect(side).toBeAttached();
	const left = await main.boundingBox();
	const right = await side.boundingBox();
	if (wide) expect(right!.x).toBeGreaterThanOrEqual(left!.x + left!.width);
	else expect(right!.y).toBeGreaterThanOrEqual(left!.y + left!.height);
}
