/**
 * Display rules for Exam prep's "Your exam" column (`/course/[id]/exam`): the collapsed line shown
 * once an exam date is saved. Pure, so the route stays thin.
 *
 * @see docs/UX_FIX_PASS.md B9; DESIGN §10 Exam prep, §13 Words students see
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = [
	'Jan',
	'Feb',
	'Mar',
	'Apr',
	'May',
	'Jun',
	'Jul',
	'Aug',
	'Sep',
	'Oct',
	'Nov',
	'Dec'
] as const;

/**
 * "Exam: Fri 12 Dec 2026" from a stored `YYYY-MM-DD` date, with ", 09:00" when a start time is
 * set. A date that doesn't parse is shown as stored.
 */
export function examSummary(examDate: string, examTime: string | null): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(examDate);
	const when = match ? calendarDay(Number(match[1]), Number(match[2]), Number(match[3])) : null;
	const day = when ?? examDate;
	return examTime ? `Exam: ${day}, ${examTime}` : `Exam: ${day}`;
}

/** "Fri 12 Dec 2026", or `null` for a day that doesn't exist (2026-02-30). */
function calendarDay(year: number, month: number, day: number): string | null {
	const date = new Date(year, month - 1, day);
	if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
		return null;
	}
	return `${WEEKDAYS[date.getDay()]} ${day} ${MONTHS[month - 1]} ${year}`;
}
