/**
 * Yuki's words for each step of the first-run walkthrough (UX_FIX_PASS B2): import or sample, pick
 * what to study, set an exam date, first session. Gentle offers, never pushes or guilt.
 *
 * @see Decisions log "UX pass Q9"
 */
const STEPS = [
	'Start with one of our courses (Try our courses), or bring your own lectures with Import notes.',
	'Open a course from your shelf to pick what to study.',
	"Got an exam? Set its date in Exam prep and I'll plan around it.",
	'Ready when you are: Learn walks you through a topic one short section at a time.'
] as const;

/** The words for a 1-based step. */
export function walkthroughText(step: number): string {
	return STEPS[Math.min(Math.max(step, 1), STEPS.length) - 1] ?? STEPS[0];
}
