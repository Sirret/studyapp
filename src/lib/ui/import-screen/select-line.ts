/**
 * Selects one line of the paste box and scrolls it into view, so a skipped line in the Check step
 * can be found in the text (Phase 5 import preview: "tap an error to see its line").
 */
export function selectLine(area: HTMLTextAreaElement, line: number): void {
	const lines = area.value.split(/\r\n|\r|\n/);
	const start = lines.slice(0, line - 1).reduce((sum, item) => sum + item.length + 1, 0);
	area.focus();
	area.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
	const lineHeight = Number.parseFloat(getComputedStyle(area).lineHeight);
	if (Number.isFinite(lineHeight)) area.scrollTop = (line - 1) * lineHeight;
}
