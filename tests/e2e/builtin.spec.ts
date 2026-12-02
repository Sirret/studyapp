import { expect, test, type Page } from '@playwright/test';

/**
 * Built-in courses (Decisions log "Built-in courses: my own packs, real import pipeline, added on
 * request") and the card list's editor link (Decisions log "Fix: editor link base path").
 *
 * Navigation is relative ("./", "courses"), so the same spec runs at the root and under the
 * GitHub Pages sub-path: `npm run test:e2e:base` builds with BASE_PATH=/studyapp and runs it there.
 */
const COURSES = ['Information Security', 'Data Communications', 'Database Systems II'];

/** The app's base path as served ('' at the root, '/studyapp' on Pages). */
function basePath(page: Page): string {
	return new URL(page.url()).pathname.replace(/\/$/, '');
}

test.describe('built-in courses', () => {
	test.use({ reducedMotion: 'reduce', actionTimeout: 15_000 });

	test('Welcome → Add my courses → three courses; Database II pictures open under the base path', async ({
		page
	}) => {
		test.setTimeout(180_000);
		await page.goto('./');
		const base = basePath(page);
		await expect(page.getByRole('heading', { name: 'Welcome.' })).toBeVisible();

		await page.locator('[data-add-my-courses]').click();
		const sheet = page.getByRole('dialog', { name: 'Add my courses' });
		await expect(sheet.locator('[data-builtin]')).toHaveCount(3);
		await expect(sheet.getByRole('img', { name: 'Ticked' })).toHaveCount(3);
		// Untick and tick again: the button counts what will be added.
		await sheet.getByRole('button', { name: /Data Communications/ }).click();
		await expect(sheet.locator('[data-add-builtin]')).toHaveText(/Add 2 courses/);
		await sheet.getByRole('button', { name: /Data Communications/ }).click();
		await sheet.locator('[data-add-builtin]').click();
		await expect(sheet).toBeHidden({ timeout: 120_000 });

		// Home now shows the den with the three courses on its shelf.
		for (const name of COURSES) {
			await expect(page.locator(`[data-shelf-course="${name}"]`)).toBeVisible();
		}
		await page.goto('courses');
		for (const name of COURSES) {
			await expect(page.getByRole('article', { name })).toBeVisible();
		}

		// Already added: the sheet says so and adds nothing.
		await page.locator('[data-add-my-courses]').click();
		const again = page.getByRole('dialog', { name: 'Add my courses' });
		await expect(again.getByRole('img', { name: 'Added' })).toHaveCount(3);
		await expect(again.locator('[data-add-builtin]')).toBeDisabled();
		await page.keyboard.press('Escape');

		// Database II: its card list links each picture to the image editor, under the base path.
		await page
			.getByRole('article', { name: 'Database Systems II' })
			.getByRole('link', { name: 'Open course' })
			.click();
		await page.locator('[data-see-all-cards]').click();
		const editorLinks = page.locator('a[data-edit-in-editor][href*="/image/"]');
		await expect(editorLinks).toHaveCount(4);
		const href = await editorLinks.first().getAttribute('href');
		expect(href).toMatch(new RegExp(`^${base}/course/[^/]+/image/[^/]+$`));
		await page.locator('a[data-edit-in-editor][href*="/diagram/"]').first().waitFor();
		await expect(page.locator('a[data-edit-in-editor][href*="/diagram/"]')).toHaveCount(3);

		await editorLinks.first().click();
		await expect(page).toHaveURL(new RegExp(`${base}/course/[^/]+/image/[^/]+$`));
		const picture = page.locator('[data-occlusion-editor] [data-figure="occlusion"] img');
		await expect(picture).toBeVisible();
		await expect
			.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
			.toBeGreaterThan(0);
		// The import placed its boxes: they show in the editor, ready to move.
		await expect(page.locator('[data-occlusion-editor] [data-box-id]').first()).toBeVisible();
	});
});
