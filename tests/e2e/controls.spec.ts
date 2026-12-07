import { expect, test, type Locator } from '@playwright/test';

/**
 * The UX pass's interactive pieces in the style guide (DESIGN §7: Menu, SearchField, Stepper,
 * WalkthroughCard, ZoomFrame), in the light pane of `/dev/ui#controls`. Mobile only: the behaviour
 * is the same at every width; layout is covered by `layout.spec.ts` and `visual.spec.ts`.
 */
let pane: Locator;

test.beforeEach(async ({ page }) => {
	await page.goto('/dev/ui');
	pane = page.locator('[data-guide-section="controls"] [data-guide-theme="light"]');
	await expect(pane).toBeVisible();
});

test.describe('Menu', () => {
	test('opens on the first action, moves with the arrows, Esc closes back to the button', async ({
		page
	}) => {
		const trigger = pane.getByRole('button', { name: 'More for Networking' });
		await trigger.click();
		const menu = page.getByRole('menu', { name: 'More for Networking' }).first();
		await expect(menu).toBeVisible();
		await expect(menu.getByRole('menuitem', { name: 'Colour' })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(menu.getByRole('menuitem', { name: 'Add to folder' })).toBeFocused();
		await page.keyboard.press('End');
		await expect(menu.getByRole('menuitem', { name: 'Move to top' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(trigger).toBeFocused();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
	});

	test('choosing an action runs it, closes the menu and focuses the button', async ({ page }) => {
		const trigger = pane.getByRole('button', { name: 'More for Databases' });
		await trigger.click();
		await page.getByRole('menuitem', { name: 'Move to top' }).first().click();
		await expect(pane.locator('[data-menu-choice]')).toHaveText(
			'Menu choice: Move to top · Databases'
		);
		await expect(page.getByRole('menu', { name: 'More for Databases' }).first()).toBeHidden();
		await expect(trigger).toBeFocused();
	});

	test('a tap outside closes it', async ({ page }) => {
		await pane.getByRole('button', { name: 'More for Networking' }).click();
		const menu = page.getByRole('menu', { name: 'More for Networking' }).first();
		await expect(menu).toBeVisible();
		await page.mouse.click(4, 4);
		await expect(menu).toBeHidden();
	});

	test('the list stays inside the screen', async ({ page }) => {
		await pane.getByRole('button', { name: /More for Operating systems/ }).click();
		const box = await page
			.getByRole('menu', { name: /More for Operating systems/ })
			.first()
			.boundingBox();
		const width = page.viewportSize()?.width ?? 0;
		expect(box).not.toBeNull();
		expect(box!.x).toBeGreaterThanOrEqual(0);
		expect(box!.x + box!.width).toBeLessThanOrEqual(width);
	});
});

test('SearchField: clear shows with text, empties the field and keeps focus in it', async () => {
	const field = pane.getByRole('searchbox', { name: 'Search courses' });
	const clear = pane.getByRole('button', { name: 'Clear search' });
	await expect(clear).toHaveCount(0);
	await field.fill('net');
	await expect(pane.getByText('Filtering by: “net”')).toBeVisible();
	await clear.click();
	await expect(field).toHaveValue('');
	await expect(field).toBeFocused();
	await expect(clear).toHaveCount(0);
});

test('Stepper: an earlier step goes back; the current step is marked', async () => {
	const steps = pane.getByRole('navigation', { name: 'Import steps' });
	await expect(steps.getByText('Step 4 of 5')).toBeVisible();
	await expect(steps.locator('[aria-current="step"]')).toHaveText('Check');
	await expect(steps.getByRole('button', { name: 'Done' })).toHaveCount(0);
	await steps.getByRole('button', { name: 'Get the prompt' }).click();
	await expect(steps.getByText('Step 2 of 5')).toBeVisible();
	await expect(steps.locator('[aria-current="step"]')).toHaveText('Get the prompt');
});

test('WalkthroughCard: Next steps through, Skip ends it, never a dialog', async ({ page }) => {
	const card = pane.getByRole('complementary', { name: 'Getting started' });
	await expect(card.getByText('Step 1 of 4')).toBeVisible();
	await card.getByRole('button', { name: 'Next' }).click();
	await expect(card.getByText('Step 2 of 4')).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await card.getByRole('button', { name: 'Skip' }).click();
	await expect(pane.getByRole('button', { name: 'Replay the walkthrough' })).toBeVisible();
});

test('ZoomFrame: buttons step the zoom and stop at the ends', async () => {
	const zoomOut = pane.getByRole('button', { name: 'Zoom out' });
	const zoomIn = pane.getByRole('button', { name: 'Zoom in' });
	const picture = pane.getByRole('img', { name: /router above a switch/ });
	const before = (await picture.boundingBox())?.width ?? 0;
	await expect(zoomOut).toBeDisabled();
	await zoomIn.click();
	await zoomIn.click();
	await expect(pane.getByText('200%')).toBeVisible();
	const after = (await picture.boundingBox())?.width ?? 0;
	expect(after).toBeCloseTo(before * 2, 0);
	await zoomIn.click();
	await zoomIn.click();
	await expect(pane.getByText('300%')).toBeVisible();
	await expect(zoomIn).toBeDisabled();
});

test('StickyFooter: stuck (with its line) while the question runs past the box, not at the end', async () => {
	const scroller = pane.locator('.scroller');
	const footer = pane.locator('.sticky-footer');
	await scroller.scrollIntoViewIfNeeded();
	await expect(footer).toHaveAttribute('data-stuck', 'true');
	await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight));
	await expect(footer).toHaveAttribute('data-stuck', 'false');
});
