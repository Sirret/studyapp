import { expect, test, type Page } from '@playwright/test';

/**
 * The Shelf (UX_FIX_PASS B4, Part C): search, the four sorts, book cards with a "…" menu
 * (Colour, Add to folder, My order moves), folder shelves (new, collapse, delete) and the header
 * actions. One Rich seed (six courses, five with exams) serves the whole flow.
 *
 * @see Decisions log "UX pass 2b shelf"
 */
test.describe('shelf', () => {
	test.use({ reducedMotion: 'reduce' });

	/** The book titles in one shelf section, top to bottom. */
	async function titles(page: Page, shelf: string): Promise<string[]> {
		return page
			.locator(`[data-shelf="${shelf}"] [data-book]`)
			.evaluateAll((books) => books.map((book) => book.getAttribute('data-book') ?? ''));
	}

	async function menuFor(page: Page, scope: string, title: string, item: string): Promise<void> {
		const book = page.locator(`[data-shelf="${scope}"] [data-book="${title}"]`);
		await book.getByRole('button', { name: `More for ${title}` }).click();
		await page
			.getByRole('menu', { name: `More for ${title}` })
			.getByRole('menuitem', { name: item })
			.click();
	}

	test('search, sorts, folders, colour and My order', async ({ page }) => {
		test.setTimeout(180_000);
		await page.goto('/dev/seed');
		await page.locator('[data-seed-rich]').click();
		await expect(page.locator('[data-seed-status]')).toHaveText(/^Done: 6 courses/, {
			timeout: 120_000
		});
		await page.goto('/courses');
		const all = 'All courses';
		await expect(page.locator(`[data-shelf="${all}"] [data-book]`)).toHaveCount(6);

		// Nearest exam (default): soonest first, the course with no exam last.
		expect(await titles(page, all)).toStrictEqual([
			'Networking basics',
			'Database storage',
			'Networks and databases',
			'Database storage II (final)',
			'Imported with errors',
			'Systems analysis'
		]);
		await expect(page.locator('[data-no-exam-hint="Systems analysis"]')).toBeVisible();

		// Live search by title; nothing found says so.
		const search = page.getByRole('searchbox', { name: 'Search your courses' });
		await search.fill('storage');
		expect(await titles(page, all)).toStrictEqual([
			'Database storage',
			'Database storage II (final)'
		]);
		await search.fill('zzz');
		await expect(page.locator('[data-no-match]')).toBeVisible();
		await search.fill('');

		await page.getByLabel('Sort').selectOption('name');
		expect((await titles(page, all))[0]).toBe('Database storage');

		// New folder; a name taken in other case is refused.
		await page.locator('[data-new-folder]').click();
		await page.locator('[data-folder-name]').fill('  Year 2 ');
		await page.locator('[data-save-folder]').click();
		const folder = page.locator('[data-shelf="Year 2"]');
		await expect(folder).toContainText('0 courses');
		await page.locator('[data-new-folder]').click();
		await page.locator('[data-folder-name]').fill('year 2');
		await page.locator('[data-save-folder]').click();
		await expect(page.locator('[data-folder-problem]')).toHaveText(
			'You already have a folder with that name.'
		);
		await page
			.getByRole('dialog', { name: 'New folder' })
			.getByRole('button', { name: 'Cancel' })
			.click();

		// Add to folder: the course moves out of "All courses" into the folder's shelf.
		await menuFor(page, all, 'Systems analysis', 'Add to folder');
		await page.locator('[data-folder-choice="Year 2"]').click();
		await page.locator('[data-save-folders]').click();
		await expect(folder.locator('[data-book="Systems analysis"]')).toBeVisible();
		await expect(folder).toContainText('1 course');
		await expect(page.locator(`[data-shelf="${all}"] [data-book]`)).toHaveCount(5);

		// Colour: the cover strip takes the chosen book colour.
		await menuFor(page, 'Year 2', 'Systems analysis', 'Colour');
		await page
			.getByRole('dialog', { name: 'Colour for Systems analysis' })
			.getByText('Plum')
			.click();
		await page.locator('[data-save-colour]').click();
		await expect(
			folder.locator('[data-book="Systems analysis"] [data-cover="plum"]')
		).toBeVisible();

		// My order: the moves appear only there; Move to top is kept after a reload.
		await page.getByLabel('Sort').selectOption('mine');
		await menuFor(page, all, 'Networks and databases', 'Move to top');
		await expect.poll(async () => (await titles(page, all))[0]).toBe('Networks and databases');
		await page.reload();
		await page.getByLabel('Sort').selectOption('mine');
		await expect.poll(async () => (await titles(page, all))[0]).toBe('Networks and databases');

		// Collapse a folder's shelf, then delete the folder: its course goes back to "All courses".
		const toggle = folder.getByRole('button', { name: /^Year 2/ });
		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect(folder.locator('[data-book]')).toBeHidden();
		await folder.getByRole('button', { name: 'More for the folder Year 2' }).click();
		await page.getByRole('menuitem', { name: 'Delete folder' }).click();
		await page.locator('[data-confirm]').click();
		await expect(folder).toHaveCount(0);
		await expect(page.locator(`[data-shelf="${all}"] [data-book]`)).toHaveCount(6);

		// Three book columns at desktop width (A2).
		await page.setViewportSize({ width: 1440, height: 900 });
		const lefts = await page
			.locator(`[data-shelf="${all}"] [data-book]`)
			.evaluateAll((books) => books.slice(0, 3).map((book) => book.getBoundingClientRect().left));
		expect(new Set(lefts.map(Math.round)).size).toBe(3);

		// Header actions: Availability opens the planner at "Your study time".
		await page.getByRole('link', { name: 'Availability' }).click();
		await page.waitForURL(/\/planner#availability$/);
		await expect(page.locator('#availability')).toBeInViewport();
	});
});
