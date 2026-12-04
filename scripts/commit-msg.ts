/**
 * The `commit-msg` git hook (installed by simple-git-hooks): rejects a commit whose message credits
 * an AI assistant, so Claude never shows up as a contributor. Usage: `node scripts/commit-msg.ts <file>`.
 *
 * @see scripts/lib/ai-credit.ts
 */
import { readFileSync } from 'node:fs';
import { aiCreditLines } from './lib/ai-credit.ts';

const file = process.argv[2];
if (!file) {
	console.error('commit-msg: no message file given');
	process.exit(1);
}
const lines = aiCreditLines(readFileSync(file, 'utf8'));
if (lines.length > 0) {
	console.error('Commit refused: the message credits an AI assistant. Remove these lines:');
	for (const line of lines) console.error(`  ${line}`);
	process.exit(1);
}
