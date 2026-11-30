import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CourseColorSchema } from '#lib/db/schemas/common.ts';
import {
	BOOK_COLORS,
	COURSE_COLORS,
	contrastRatio,
	LAMP_LINE,
	LIGHT_COVERS,
	NON_TEXT_PAIRS,
	TEXT_PAIRS,
	THEME_COLORS,
	type ThemeName
} from '#lib/design/tokens.ts';

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;
const THEMES: ThemeName[] = ['light', 'dark'];

/** `--name: value;` declarations of a CSS file. */
function declarations(path: string): Map<string, string> {
	const css = readFileSync(path, 'utf8');
	return new Map(
		[...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [
			m[1] as string,
			(m[2] as string).trim()
		])
	);
}

const base = declarations('src/lib/design/tokens/base.css');
const semantic = declarations('src/lib/design/tokens/semantic.css');
const themeFiles: Record<ThemeName, Map<string, string>> = {
	light: declarations('src/lib/design/themes/light.css'),
	dark: declarations('src/lib/design/themes/lamp.css')
};

/** A theme token's value, resolving `var(--c-…)` / `var(--l-…)` through the base tokens. */
function resolve(theme: ThemeName, token: string): string | undefined {
	const value = themeFiles[theme].get(token);
	const ref = value?.match(/^var\(--([\w-]+)\)$/)?.[1];
	return ref ? base.get(ref) : value;
}

describe('tokens.ts mirrors the theme files (DESIGN §3, §4)', () => {
	it.each(THEMES)('%s: every mirrored colour matches its CSS value', (theme) => {
		for (const [token, hex] of Object.entries(THEME_COLORS[theme])) {
			expect(resolve(theme, token), `--${token}`).toBe(hex);
		}
	});

	it('book colours: semantic.css and BOOK_COLORS agree, and the names are the stored ones', () => {
		const baseOf = (token: string) =>
			base.get(semantic.get(token)?.match(/^var\(--([\w-]+)\)$/)?.[1] ?? '');
		for (const color of COURSE_COLORS) {
			expect(baseOf(`course-${color}`), `--course-${color}`).toBe(BOOK_COLORS[color].cover);
			expect(baseOf(`on-course-${color}`), `--on-course-${color}`).toBe(BOOK_COLORS[color].text);
		}
		expect([...COURSE_COLORS]).toStrictEqual(CourseColorSchema.options);
		expect(resolve('dark', 'lamp-line')).toBe(LAMP_LINE);
		expect(resolve('light', 'lamp-line')).toBe('transparent');
	});

	it('both themes define the same tokens', () => {
		expect([...themeFiles.dark.keys()].sort()).toStrictEqual([...themeFiles.light.keys()].sort());
	});
});

describe('contrast (DESIGN §11)', () => {
	it.each(THEMES)('%s: text pairs reach 4.5:1', (theme) => {
		const colors = THEME_COLORS[theme];
		const failures = TEXT_PAIRS.filter(
			([fg, bg]) => contrastRatio(colors[fg], colors[bg]) < AA_TEXT
		);
		expect(failures).toStrictEqual([]);
	});

	it.each(THEMES)('%s: icons and focus rings reach 3:1', (theme) => {
		const colors = THEME_COLORS[theme];
		const failures = NON_TEXT_PAIRS.filter(
			([fg, bg]) => contrastRatio(colors[fg], colors[bg]) < AA_NON_TEXT
		);
		expect(failures).toStrictEqual([]);
	});

	it('book colours: text on every cover reaches 4.5:1 (DESIGN §4.1)', () => {
		for (const color of COURSE_COLORS) {
			const { cover, text } = BOOK_COLORS[color];
			expect(contrastRatio(text, cover), color).toBeGreaterThanOrEqual(AA_TEXT);
		}
	});

	it.each(THEMES)('%s: light covers get an ink border that reaches 3:1 on the page', (theme) => {
		const { outline, bg } = THEME_COLORS[theme];
		expect(LIGHT_COVERS).toStrictEqual(['brass', 'blush']);
		expect(contrastRatio(outline, bg)).toBeGreaterThanOrEqual(AA_NON_TEXT);
	});

	it('lamp-light: the lamp line reaches 3:1 on every dark cover', () => {
		const dark = COURSE_COLORS.filter((color) => !LIGHT_COVERS.includes(color));
		for (const color of dark) {
			expect(contrastRatio(LAMP_LINE, BOOK_COLORS[color].cover), color).toBeGreaterThanOrEqual(
				AA_NON_TEXT
			);
		}
	});

	it('computes the WCAG ratio', () => {
		expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
		expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
	});
});
