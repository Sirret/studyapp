import { expect, type Page } from '@playwright/test';

/** The steps' main buttons and the paste box (UX_FIX_PASS B6). */
export const pasteArea = (page: Page) => page.getByLabel("Paste the chatbot's text");
export const nextButton = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });
export const checkButton = (page: Page) => page.getByRole('button', { name: 'Check', exact: true });
export const addButton = (page: Page) => page.getByRole('button', { name: /^Add to course/ });

/** Picks a RadioList option by tapping its row (the radio itself is drawn by the row). */
export async function pickRadio(page: Page, name: string): Promise<void> {
	const radio = page.getByRole('radio', { name, exact: true });
	await page.locator('label').filter({ has: radio }).click();
	await expect(radio).toBeChecked();
}

/**
 * From the Course step: a new course named `name` (or the existing course of that name), then on
 * through Get the prompt to Paste the reply.
 */
export async function toPasteStep(page: Page, name = 'Networks', existing = false): Promise<void> {
	if (existing) await pickRadio(page, name);
	else await page.getByLabel('Course name').fill(name);
	await nextButton(page).click();
	await expect(
		page.getByRole('heading', { name: 'Copy the prompt into your chatbot' })
	).toBeVisible();
	await nextButton(page).click();
	await expect(pasteArea(page)).toBeVisible();
}

/** Opens the import screen and goes to Paste the reply with a new course. */
export async function openAtPaste(page: Page, name = 'Networks'): Promise<void> {
	await page.goto('/import');
	await toPasteStep(page, name);
}

/** Pastes `text`, checks it, and waits for the Check step. */
export async function pasteAndCheck(page: Page, text: string): Promise<void> {
	await pasteArea(page).fill(text);
	await checkButton(page).click();
	await expect(page.getByRole('region', { name: 'Preview' })).toBeVisible();
}

/** A whole import into a new course: paste, check, add; ends on the Done step. */
export async function importInto(page: Page, name: string, text: string): Promise<void> {
	await openAtPaste(page, name);
	await pasteAndCheck(page, text);
	await addButton(page).click();
	await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible();
}
