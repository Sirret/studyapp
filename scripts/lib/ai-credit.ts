/**
 * Commit message rules the `commit-msg` hook enforces (the user's rules, 2026-12-04):
 * - no credit to an AI assistant: no "Co-Authored-By: Claude …", no Anthropic address, no
 *   "Generated with Claude Code" footer (GitHub turns such a trailer into a listed contributor);
 * - a short subject: one line of at most COMMIT_SUBJECT_MAX characters (merge and revert
 *   subjects written by git are exempt). Details go in an optional short body or the docs.
 *
 * @see scripts/commit-msg.ts
 */
const BANNED: readonly RegExp[] = [
	/^\s*co-authored-by:.*(claude|anthropic)/im,
	/noreply@anthropic\.com/i,
	/generated with \[?claude/i
];

/** Longest commit subject line, in characters. */
export const COMMIT_SUBJECT_MAX = 72;

/** The message without git's comment lines. */
function contentLines(message: string): string[] {
	return message.split(/\r?\n/).filter((line) => !line.startsWith('#'));
}

/** The lines of a commit message that credit an AI assistant (empty when the message is fine). */
export function aiCreditLines(message: string): string[] {
	return contentLines(message).filter((line) => BANNED.some((pattern) => pattern.test(line)));
}

/** Why the subject line is too long, or null when it is fine. */
export function subjectProblem(message: string): string | null {
	const subject = contentLines(message).find((line) => line.trim() !== '') ?? '';
	if (/^(Merge|Revert) /.test(subject)) return null;
	if (subject.length <= COMMIT_SUBJECT_MAX) return null;
	return `The subject line is ${subject.length} characters; keep it to ${COMMIT_SUBJECT_MAX} and put details in a short body.`;
}
