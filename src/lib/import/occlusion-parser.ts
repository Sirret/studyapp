import { IMPORT_BOX_ROUNDING } from '#lib/config/defaults.ts';
import type { ImportError, PlacedBox } from './ast.ts';
import { finishBlock, isBlockChecked, type BlockOutput, type RawBlock } from './block-parsers.ts';

const BOX_LINE = /^box:\s*(.*)$/;
const HIDE_LINE = /^hide:\s*(.*)$/;
/** Where a label ends and its position starts: the last spaced `@`, so `user @ host` can be a label. */
const POSITION_MARK = ' @ ';
/** A plain decimal: no sign, no exponent. */
const NUMBER = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

const POSITION_HELP = 'Write "box: <label> @ x y w h", with 4 numbers from 0 to 1.';

/** What one `box:` line said: a label to place, a placed box, or a bad position (label kept). */
type BoxLine =
	| { kind: 'label'; label: string }
	| { kind: 'placed'; box: PlacedBox }
	| { kind: 'bad'; label: string; message: string };

/** Whether `value` is in [0, 1], give or take the rounding allowance. */
function withinImage(value: number): boolean {
	return value >= -IMPORT_BOX_ROUNDING && value <= 1 + IMPORT_BOX_ROUNDING;
}

/**
 * Checks `x y w h` (fractions of the image, top-left origin) and clamps rounding: each 0–1,
 * w and h above 0, x + w ≤ 1 and y + h ≤ 1, with `IMPORT_BOX_ROUNDING` to spare.
 */
function readPosition(label: string, text: string): BoxLine {
	const parts = text.trim().split(/\s+/);
	if (parts.length !== 4 || !parts.every((part) => NUMBER.test(part))) {
		return { kind: 'bad', label, message: `"${label}": ${POSITION_HELP}` };
	}
	const [x, y, w, h] = parts.map(Number) as [number, number, number, number];
	const problem = rangeProblem(x, y, w, h);
	if (problem) return { kind: 'bad', label, message: `"${label}": ${problem}` };
	const cx = Math.min(1, Math.max(0, x));
	const cy = Math.min(1, Math.max(0, y));
	const cw = Math.min(w, 1 - cx);
	const ch = Math.min(h, 1 - cy);
	if (!(cw > 0) || !(ch > 0)) {
		return {
			kind: 'bad',
			label,
			message: `"${label}": the box needs a width and a height above 0.`
		};
	}
	return { kind: 'placed', box: { label, x: cx, y: cy, w: cw, h: ch } };
}

/** What is wrong with `x y w h` beyond the rounding allowance, if anything. */
function rangeProblem(x: number, y: number, w: number, h: number): string | undefined {
	if ([x, y, w, h].some((value) => !withinImage(value))) {
		return `each number must be from 0 to 1. ${POSITION_HELP}`;
	}
	if (x + w > 1 + IMPORT_BOX_ROUNDING || y + h > 1 + IMPORT_BOX_ROUNDING) {
		return 'the box goes past the edge of the picture (x + w and y + h must be at most 1).';
	}
	return undefined;
}

/** Reads the text after `box:`. */
function readBoxLine(text: string): BoxLine | undefined {
	// A trailing " @" (the line was trimmed) is a position with no numbers.
	const spaced = text.endsWith(POSITION_MARK.trimEnd()) ? `${text} ` : text;
	const mark = spaced.lastIndexOf(POSITION_MARK);
	if (mark === -1) return text === '' ? undefined : { kind: 'label', label: text };
	const label = spaced.slice(0, mark).trim();
	if (label === '') return undefined;
	return readPosition(label, spaced.slice(mark + POSITION_MARK.length));
}

/** The block's parts, gathered line by line. */
interface OcclusionParts {
	labels: string[];
	boxes: PlacedBox[];
	hide?: 'one' | 'all';
	errors: ImportError[];
}

function addBox(parts: OcclusionParts, line: number, read: BoxLine): void {
	if (read.kind === 'placed') {
		parts.boxes.push(read.box);
		return;
	}
	// A bad position is reported, and its label still goes to "To place" (never dropped).
	if (read.kind === 'bad') parts.errors.push({ line, message: read.message });
	if (!parts.labels.includes(read.label)) parts.labels.push(read.label);
}

function addHide(parts: OcclusionParts, line: number, value: string): void {
	if (parts.hide !== undefined) {
		parts.errors.push({ line, message: 'Write "hide:" only once under @occlusion.' });
	} else if (value === 'all' || value === 'one') {
		parts.hide = value;
	} else {
		parts.errors.push({ line, message: 'Write "hide: all" or "hide: one".' });
	}
}

function readLines(raw: RawBlock): OcclusionParts {
	const parts: OcclusionParts = { labels: [], boxes: [], errors: [] };
	for (const { line, text } of raw.lines) {
		const box = BOX_LINE.exec(text);
		const hide = HIDE_LINE.exec(text);
		const read = box ? readBoxLine((box[1] ?? '').trim()) : undefined;
		if (read) addBox(parts, line, read);
		else if (hide) addHide(parts, line, (hide[1] ?? '').trim());
		else {
			parts.errors.push({
				line,
				message:
					'Under @occlusion, write only "box: <label>", "box: <label> @ x y w h" or "hide: all | one" lines.'
			});
		}
	}
	return parts;
}

/**
 * `@occlusion <file>`, with optional `box: <label>` lines (labels the student places in the
 * editor), `box: <label> @ x y w h` lines (boxes already placed) and one `hide: all | one`.
 * Another line under it is an error; the block is still kept.
 *
 * @see BUILD_PLAN §4.1, §7.1; Decisions log "Phase 6 step 6", "Import: box positions"
 */
export function parseOcclusion(raw: RawBlock): BlockOutput {
	const { labels, boxes, hide, errors } = readLines(raw);
	if (raw.argument === '') {
		return { errors: [{ line: raw.line, message: '@occlusion needs a file name.' }, ...errors] };
	}
	return finishBlock(
		raw,
		{
			kind: 'occlusion',
			line: raw.line,
			isChecked: isBlockChecked(raw),
			file: raw.argument,
			labels,
			...(boxes.length > 0 ? { boxes } : {}),
			...(hide ? { hide } : {})
		},
		errors
	);
}
