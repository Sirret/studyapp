import postcssGlobalData from '@csstools/postcss-global-data';
import postcssCustomMedia from 'postcss-custom-media';

/**
 * Breakpoint tokens: every stylesheet (global CSS and Svelte <style> blocks, through vitePreprocess)
 * sees the @custom-media definitions in breakpoints.css, which are compiled to plain media queries.
 * Build-time only; nothing ships at runtime. @see DESIGN.md §10, Decisions log "UX pass Q1".
 */
export default {
	plugins: [
		postcssGlobalData({ files: ['src/lib/design/tokens/breakpoints.css'] }),
		postcssCustomMedia()
	]
};
