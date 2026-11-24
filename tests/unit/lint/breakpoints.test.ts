import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import config from '../../../postcss.config.js';

/**
 * Breakpoints are tokens: `src/lib/design/tokens/breakpoints.css` is the only place a breakpoint
 * width is written, and every other stylesheet uses `@media (--tablet | --desktop | --wide)`.
 *
 * @see DESIGN.md §10 (breakpoints) and the Decisions log "UX pass Q1"
 */
const ROOT = join(import.meta.dirname, '../../..');
const TOKENS = 'src/lib/design/tokens/breakpoints.css';

function styleFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return styleFiles(path);
		return /\.(svelte|css)$/u.test(entry.name) ? [path] : [];
	});
}

/** `@media` preludes that compare a width (or height) against a literal length. */
function literalBreakpoints(source: string): string[] {
	const preludes = [...source.matchAll(/@media([^{]*)\{/gu)].map((match) =>
		(match[1] ?? '').trim()
	);
	return preludes.filter((prelude) => /(width|height)\s*(:|[<>]=?)\s*\d/u.test(prelude));
}

describe('breakpoint tokens', () => {
	it('defines the three breakpoints with the spec widths', () => {
		const tokens = readFileSync(join(ROOT, TOKENS), 'utf8');
		expect(tokens).toContain('@custom-media --tablet (min-width: 768px);');
		expect(tokens).toContain('@custom-media --desktop (min-width: 1024px);');
		expect(tokens).toContain('@custom-media --wide (min-width: 1280px);');
	});

	it('has no width literal in any other @media query under src/', () => {
		const offenders = styleFiles(join(ROOT, 'src'))
			.map((path) => relative(ROOT, path).split(sep).join('/'))
			.filter((path) => path !== TOKENS)
			.flatMap((path) => {
				const found = literalBreakpoints(readFileSync(join(ROOT, path), 'utf8'));
				return found.map((prelude) => `${path}: @media ${prelude}`);
			});
		expect(offenders).toEqual([]);
	});

	it('compiles the tokens into plain media queries with the project PostCSS config', async () => {
		const css = [
			'@media (--desktop) { a { color: red } }',
			'@media not all and (--tablet) { b { color: red } }',
			'@media (--wide) { i { color: red } }'
		].join('\n');
		const result = await postcss(config.plugins).process(css, { from: join(ROOT, 'src/x.css') });
		expect(result.css).toContain('@media (min-width: 1024px)');
		expect(result.css).toContain('@media not all and (min-width: 768px)');
		expect(result.css).toContain('@media (min-width: 1280px)');
		expect(result.css).not.toContain('--desktop');
		expect(result.css).not.toContain('@custom-media');
	});
});
