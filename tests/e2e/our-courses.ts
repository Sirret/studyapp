import type { Page } from '@playwright/test';

/**
 * Welcome → "Try our courses" → tick one course → Add (Decisions log "Try our courses replaces
 * Built-in courses; nothing pre-ticked"). One course added from Welcome opens its course page.
 * The sample (`sample`, "Sample: Network security") is the first entry.
 */
export async function addOurCourse(page: Page, id = 'sample'): Promise<void> {
	await page.locator('[data-try-our-courses]').click();
	const sheet = page.getByRole('dialog', { name: 'Try our courses' });
	await sheet.locator(`[data-builtin="${id}"] button`).click();
	await sheet.locator('[data-add-builtin]').click();
}
