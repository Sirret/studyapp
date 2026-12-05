import type { Traced } from './trace.ts';

/**
 * A reading section's paragraphs. Blank-line paragraphs are kept as they are; a text without
 * them is split into paragraphs of about `READING_TARGET_WORDS` words once it is over
 * `READING_SPLIT_OVER_WORDS`, always at a sentence end (never mid-sentence).
 *
 * @see UX_FIX_PASS B8; Decisions log "UX pass 2d paragraphs"
 */
export function splitParagraphs(text: string): Traced<string[]> {
	void text;
	throw new Error('not implemented');
}
