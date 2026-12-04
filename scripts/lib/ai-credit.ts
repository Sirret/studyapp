/**
 * Commit messages must not credit an AI assistant (the user's rule, 2026-12-04): no
 * "Co-Authored-By: Claude …" or any trailer or line naming Anthropic, and no "Generated with
 * Claude Code" footer. GitHub turns such a trailer into a listed contributor.
 *
 * @see scripts/commit-msg.ts
 */
const BANNED: readonly RegExp[] = [
	/^\s*co-authored-by:.*(claude|anthropic)/im,
	/noreply@anthropic\.com/i,
	/generated with \[?claude/i
];

/** The lines of a commit message that credit an AI assistant (empty when the message is fine). */
export function aiCreditLines(message: string): string[] {
	return message
		.split(/\r?\n/)
		.filter((line) => !line.startsWith('#'))
		.filter((line) => BANNED.some((pattern) => pattern.test(line)));
}
