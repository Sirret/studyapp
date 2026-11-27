import type { Block } from './ast.ts';

/** Blocks that may sit inside the course map, between `@map` and the first content block. */
const MAP_REGION_KINDS = new Set<Block['kind']>([
	'bigpicture',
	'habit',
	'topic',
	'links',
	'cheat',
	'missing',
	'coverage'
]);

/**
 * The `@topic` blocks that are course-map entries: those with section lines under them inside the
 * map, which runs from `@map` to the first block that can't be part of it, or to a `@topic` whose
 * key the map already lists (the content reopening it). Every other `@topic` opens a content topic,
 * even with plain lines under it, so its notes never fall into the previous topic.
 *
 * @see docs/PROMPTS.md §3 FORMAT; docs/UX_FIX_PASS.md Part E; Decisions log "UX pass Part E"
 */
export function mapEntries(blocks: readonly Block[]): ReadonlySet<Block> {
	const entries = new Set<Block>();
	const keys = new Set<string>();
	let inMap = false;
	for (const block of blocks) {
		if (block.kind === 'map') {
			inMap = true;
			continue;
		}
		if (!inMap) continue;
		if (!MAP_REGION_KINDS.has(block.kind)) {
			inMap = false;
			continue;
		}
		if (block.kind !== 'topic') continue;
		if (block.sections.length === 0 || keys.has(block.key)) {
			inMap = false;
			continue;
		}
		keys.add(block.key);
		entries.add(block);
	}
	return entries;
}
