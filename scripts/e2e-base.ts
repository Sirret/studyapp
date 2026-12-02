/**
 * The e2e check under the GitHub Pages sub-path: builds with BASE_PATH=/studyapp (test mode, so
 * dev routes are in) and runs the base-path-aware specs against it, served under /studyapp/.
 * Leaves `build/` built for that sub-path; `npm run build:test` builds for the root again.
 *
 * @see BUILD_PLAN Decisions log "Fix: editor link base path"
 */
import { spawnSync } from 'node:child_process';

const BASE_PATH = '/studyapp';
/** Specs that navigate with relative URLs, so they run under any base. */
const SPECS = ['tests/e2e/builtin.spec.ts'];

function run(command: string, env: Record<string, string>): boolean {
	console.log(`\n> ${command}`);
	return (
		spawnSync(command, { stdio: 'inherit', shell: true, env: { ...process.env, ...env } })
			.status === 0
	);
}

const ok =
	run('npx vite build --mode test', { BASE_PATH }) &&
	run(`npx playwright test ${SPECS.join(' ')} --project=mobile`, { E2E_BASE_PATH: BASE_PATH });
process.exitCode = ok ? 0 : 1;
