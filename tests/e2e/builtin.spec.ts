import { expect, test, type Page } from '@playwright/test';

/**
 * "Try our courses" (Decisions log "Try our courses replaces Built-in courses; nothing
 * pre-ticked"; "Built-in courses: my own packs, real import pipeline, added on request") and the
 * card list's editor link (Decisions log "Fix: editor link base path").
 *
 * Navigation is relative ("./") or built from the base path, so the same spec runs at the root
 * and under the GitHub Pages sub-path: `npm run test:e2e:base` builds with BASE_PATH=/studyapp and
 * runs it there.
 */
const SAD = 'Systems Analysis and Design';
/** Little brother: the two courses for younger students. */
const LITTLE = ['science', 'english'];
/** Big brother: the sample and the six university course packs. */
const BIG = ['sample', 'infosec', 'datacoms', 'database2', 'web2', 'sad', 'dataeng'];
const CATALOG_SIZE = LITTLE.length + BIG.length;

/** The app's base path as served ('' at the root, '/studyapp' on Pages). */
function basePath(page: Page): string {
	return new URL(page.url()).pathname.replace(/\/$/, '');
}

test.describe('try our courses', () => {
	test.use({ reducedMotion: 'reduce', actionTimeout: 15_000 });

	test('Welcome → Try our courses → nothing ticked → add SAD → on the Shelf; its pictures load under the base path', async ({
		page
	}) => {
		test.setTimeout(180_000);
		await page.goto('./');
		const base = basePath(page);
		await expect(page.getByRole('heading', { name: 'Welcome.' })).toBeVisible();

		await page.locator('[data-try-our-courses]').click();
		const sheet = page.getByRole('dialog', { name: 'Try our courses' });
		await expect(sheet.locator('[data-builtin]')).toHaveCount(CATALOG_SIZE);
		// Two blocks, Little brother first, each under its plain label.
		await expect(sheet.locator('[data-group] > p')).toHaveText(['Little brother', 'Big brother']);
		const idsIn = (group: string) =>
			sheet
				.locator(`[data-group="${group}"] [data-builtin]`)
				.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-builtin')));
		expect(await idsIn('little')).toEqual(LITTLE);
		expect(await idsIn('big')).toEqual(BIG);
		// Nothing is pre-ticked: the student chooses. "Add all" is there, as the second button.
		await expect(sheet.getByRole('img', { name: 'Not ticked' })).toHaveCount(CATALOG_SIZE);
		await expect(sheet.getByRole('img', { name: 'Ticked', exact: true })).toHaveCount(0);
		await expect(sheet.locator('[data-add-builtin]')).toBeDisabled();
		await expect(sheet.locator('[data-add-all-builtin]')).toHaveText(`Add all ${CATALOG_SIZE}`);
		await sheet.locator('[data-builtin="sad"] button').click();
		await expect(sheet.locator('[data-add-builtin]')).toHaveText('Add 1 course');
		await sheet.locator('[data-add-builtin]').click();

		// One course added from Welcome opens it.
		await expect(page).toHaveURL(new RegExp(`${base}/course/[^/]+$`), { timeout: 120_000 });

		// The Shelf has it, and Try our courses at the top shows it as Added, nothing ticked.
		await page.goto(`${base}/courses`);
		await expect(page.getByRole('article', { name: SAD })).toBeVisible();
		await expect(page.getByRole('article')).toHaveCount(1);
		await page.locator('[data-try-our-courses]').click();
		const again = page.getByRole('dialog', { name: 'Try our courses' });
		await expect(
			again.locator('[data-builtin="sad"]').getByRole('img', { name: 'Added' })
		).toBeVisible();
		await expect(again.getByRole('img', { name: 'Ticked', exact: true })).toHaveCount(0);
		await expect(again.locator('[data-add-builtin]')).toBeDisabled();
		await expect(again.locator('[data-add-all-builtin]')).toHaveText(`Add all ${CATALOG_SIZE - 1}`);
		await page.keyboard.press('Escape');
		await expect(again).toBeHidden();

		// SAD opens from the Shelf; its card list links each picture to the image editor, under the base path.
		await page
			.getByRole('article', { name: SAD })
			.getByRole('link', { name: 'Open course' })
			.click();
		await page.locator('[data-see-all-cards]').click();
		const editorLinks = page.locator('a[data-edit-in-editor][href*="/image/"]');
		await expect(editorLinks).toHaveCount(4);
		const href = await editorLinks.first().getAttribute('href');
		expect(href).toMatch(new RegExp(`^${base}/course/[^/]+/image/[^/]+$`));
		await page.locator('a[data-edit-in-editor][href*="/diagram/"]').first().waitFor();
		await expect(page.locator('a[data-edit-in-editor][href*="/diagram/"]')).toHaveCount(3);

		// A SAD picture shows: the bundled image loads, with the boxes the import placed.
		await editorLinks.first().click();
		await expect(page).toHaveURL(new RegExp(`${base}/course/[^/]+/image/[^/]+$`));
		const picture = page.locator('[data-occlusion-editor] [data-figure="occlusion"] img');
		await expect(picture).toBeVisible();
		await expect
			.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
			.toBeGreaterThan(0);
		await expect(page.locator('[data-occlusion-editor] [data-box-id]').first()).toBeVisible();
	});
});
