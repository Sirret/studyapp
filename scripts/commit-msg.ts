/**
 * The `commit-msg` git hook (installed by simple-git-hooks): rejects a commit whose message credits
 * an AI assistant (so Claude never shows up as a contributor) or whose subject line is too long.
 * Usage: `node scripts/commit-msg.ts <file>`.
 *
 * @see scripts/lib/ai-credit.ts
 */
import { readFileSync } from 'node:fs';
import { aiCreditLines, subjectProblem } from './lib/ai-credit.ts';

const file = process.argv[2];
if (!file) {
	console.error('commit-msg: no message file given');
	process.exit(1);
}
const message = readFileSync(file, 'utf8');
const lines = aiCreditLines(message);
if (lines.length > 0) {
	console.error('Commit refused: the message credits an AI assistant. Remove these lines:');
	for (const line of lines) console.error(`  ${line}`);
	process.exit(1);
}
const problem = subjectProblem(message);
if (problem) {
	console.error(`Commit refused: ${problem}`);
	process.exit(1);
}
