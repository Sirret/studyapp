import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readTable } from './idb.ts';
import {
	addButton,
	checkButton,
	importInto,
	nextButton,
	pasteAndCheck,
	pasteArea,
	pickRadio
} from './import-flow.ts';

/**
 * The import as steps (UX_FIX_PASS B6) and the re-import choice (Part D; Decisions "UX pass Q7",
 * "UX pass 2e-4 import steps").
 */
const REPLY = readFileSync(
	new URL('../fixtures/import/security_reply.txt', import.meta.url),
	'utf8'
);
const FIRST = `@map Networks
@topic osi OSI | from: Lecture I
@section One
@read
Hubs repeat bits.
@fact
hub :: repeats bits
@topic tcp TCP | from: Lecture II
@section Two
@read
TCP is reliable.
@fact
TCP :: reliable
@end`;
/** Overlaps both topics above: "Lecture 1" is "Lecture I" by number (Q8). */
const REGROUPED = `@map Networks
@topic both Both | from: Lecture 1, Lecture 2
@fact
bridge :: joins segments
@end`;

const back = (page: Page) => page.locator('[data-import-back]');

test.describe('import steps', () => {
	test('Back at every step keeps what was entered', async ({ page }) => {
		await page.goto('/import');
		const steps = page.getByRole('navigation', { name: 'Import steps' });
		// Later steps are not links yet.
		await expect(steps.getByRole('button')).toHaveCount(0);
		await page.getByLabel('Course name').fill('Networks');
		await nextButton(page).click();
		await page.getByRole('button', { name: 'Cram', exact: true }).click();
		await nextButton(page).click();
		await pasteArea(page).fill('@deck Networking');

		await back(page).click();
		await expect(page.getByRole('button', { name: 'Cram', exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await steps.getByRole('button', { name: 'Course' }).click();
		await expect(page.getByLabel('Course name')).toHaveValue('Networks');
		await expect(
			page.getByRole('heading', { name: 'Which course are these notes for?' })
		).toBeFocused();
		await nextButton(page).click();
		await nextButton(page).click();
		await expect(pasteArea(page)).toHaveValue('@deck Networking');
		// Copying the prompt and moving around created no course yet.
		expect(await readTable(page, 'courses')).toHaveLength(0);
	});

	test('a re-import overlapping two topics waits for a choice, then keeps it new', async ({
		page
	}) => {
		await importInto(page, 'Networks', FIRST);
		await page.getByRole('button', { name: 'Import more' }).click();
		await pasteAndCheck(page, REGROUPED);

		const update = page.getByRole('radio', { name: /^Update / });
		await expect(update).toHaveCount(2);
		await expect(page.getByRole('radio', { name: 'Update OSI' })).not.toBeChecked();
		await expect(page.getByRole('radio', { name: 'Update TCP' })).not.toBeChecked();
		await expect(addButton(page)).toBeDisabled();
		await expect(page.getByText('Choose where “Both” goes, then add.')).toBeVisible();

		await pickRadio(page, 'Keep as a new topic');
		await expect(page.getByText('New topic · 2 cards')).toBeVisible();
		await addButton(page).click();
		await expect(page.getByRole('status')).toContainText('Added 1 note');
		const topics = await readTable(page, 'topics');
		expect(topics.map((topic) => topic['name']).sort()).toEqual(['Both', 'OSI', 'TCP']);
	});

	test('a re-import can update one of the overlapping topics', async ({ page }) => {
		await importInto(page, 'Networks', FIRST);
		await page.getByRole('button', { name: 'Import more' }).click();
		await pasteAndCheck(page, REGROUPED);
		await pickRadio(page, 'Update TCP');
		await expect(page.getByText('Adds to TCP · 2 cards')).toBeVisible();
		await addButton(page).click();
		await expect(page.getByRole('status')).toContainText('Added 1 note');
		expect(await readTable(page, 'topics')).toHaveLength(2);
	});

	test('a reply that stopped early ends on Paste the next reply and the resume prompt', async ({
		page
	}) => {
		await importInto(page, 'Network Security', REPLY.slice(0, Math.floor(REPLY.length / 2)));
		await expect(page.getByRole('link', { name: 'Start studying' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Copy the resume prompt' })).toBeVisible();
		await page.getByRole('button', { name: 'Paste the next reply' }).click();
		await expect(pasteArea(page)).toBeFocused();
		await expect(pasteArea(page)).toHaveValue('');
		await expect(checkButton(page)).toBeDisabled();
	});
});
