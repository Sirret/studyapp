import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Block } from '#lib/import/ast.ts';
import { buildPlan } from '#lib/import/build.ts';
import { parseImport } from '#lib/import/parser.ts';
import { imageKey } from '#lib/import/zip.ts';

/**
 * `box: <label> @ x y w h` and `hide: all | one` under `@occlusion`.
 *
 * @see BUILD_PLAN Decisions log "Import: box positions"
 */
type Occlusion = Extract<Block, { kind: 'occlusion' }>;

function parse(lines: string): {
	block: Occlusion | undefined;
	errors: { line: number; message: string }[];
} {
	const { document, errors } = parseImport(`@occlusion a.png\n${lines}`);
	const block = document.blocks.find((candidate) => candidate.kind === 'occlusion');
	return { block: block as Occlusion | undefined, errors };
}

function build(text: string) {
	const { document } = parseImport(text);
	return buildPlan(document, { files: new Set([imageKey('a.png')]), newId: randomUUID });
}

describe('box: <label> @ x y w h', () => {
	it('reads a placed box as fractions of the picture, top-left origin', () => {
		const { block, errors } = parse('box: Brighton @ 0.0462 0.0938 0.1846 0.0938');
		expect(errors).toEqual([]);
		expect(block?.boxes).toEqual([
			{ label: 'Brighton', x: 0.0462, y: 0.0938, w: 0.1846, h: 0.0938 }
		]);
		expect(block?.labels).toEqual([]);
	});

	it('keeps placed boxes and plain labels apart, in order', () => {
		const { block, errors } = parse('box: CPU\nbox: Disk @ 0 0 0.5 0.5\nbox: Bus @ .5 .5 .5 .5');
		expect(errors).toEqual([]);
		expect(block?.labels).toEqual(['CPU']);
		expect(block?.boxes?.map((box) => box.label)).toEqual(['Disk', 'Bus']);
		expect(block?.boxes?.[1]).toMatchObject({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
	});

	it('keeps two placed boxes with the same label (one key can appear twice in a tree)', () => {
		const { block } = parse('box: 19 @ 0.1 0.1 0.1 0.1\nbox: 19 @ 0.5 0.5 0.1 0.1');
		expect(block?.boxes).toHaveLength(2);
	});

	it('leaves the keys out when there are no placed boxes and no hide line (older imports unchanged)', () => {
		const { block } = parse('box: CPU');
		expect(block).not.toHaveProperty('boxes');
		expect(block).not.toHaveProperty('hide');
	});

	describe('an "@" inside a label', () => {
		it('without spaces round it is part of the label', () => {
			expect(parse('box: user@host').block?.labels).toEqual(['user@host']);
		});

		it('splits on the last spaced " @ ", so earlier ones stay in the label', () => {
			const { block, errors } = parse('box: a @ b @ 0.1 0.2 0.3 0.4');
			expect(errors).toEqual([]);
			expect(block?.boxes?.[0]).toMatchObject({ label: 'a @ b', x: 0.1, y: 0.2 });
		});
	});

	describe('a bad position is an error on its line, and the label goes to "To place"', () => {
		const cases: [string, string][] = [
			['three numbers', 'box: Disk @ 0.1 0.2 0.3'],
			['five numbers', 'box: Disk @ 0.1 0.2 0.3 0.4 0.5'],
			['a word', 'box: Disk @ 0.1 0.2 wide 0.4'],
			['a negative number', 'box: Disk @ -0.1 0.2 0.3 0.4'],
			['an exponent', 'box: Disk @ 1e-1 0.2 0.3 0.4'],
			['a comma decimal', 'box: Disk @ 0,1 0.2 0.3 0.4'],
			['nothing after @', 'box: Disk @ '],
			['a number above 1', 'box: Disk @ 0.1 0.2 1.5 0.4'],
			['past the right edge', 'box: Disk @ 0.8 0.2 0.3 0.4'],
			['past the bottom edge', 'box: Disk @ 0.1 0.7 0.3 0.4'],
			['no width', 'box: Disk @ 0.1 0.2 0 0.4'],
			['no height', 'box: Disk @ 0.1 0.2 0.3 0']
		];
		it.each(cases)('%s', (_name, line) => {
			const { block, errors } = parse(`box: CPU\n${line}`);
			expect(errors).toHaveLength(1);
			expect(errors[0]?.line).toBe(3);
			expect(errors[0]?.message).toContain('"Disk"');
			expect(block?.labels).toEqual(['CPU', 'Disk']);
			expect(block).not.toHaveProperty('boxes');
		});
	});

	describe('rounding up to 0.001 is allowed and clamped to the picture', () => {
		it('clamps x + w just past 1', () => {
			const { block, errors } = parse('box: Disk @ 0.5 0.2 0.5009 0.4');
			expect(errors).toEqual([]);
			expect(block?.boxes?.[0]?.w).toBeCloseTo(0.5, 10);
		});

		it('clamps a number just above 1 and just below 0', () => {
			const { block, errors } = parse('box: Disk @ 0 0 1.0005 1.0005');
			expect(errors).toEqual([]);
			expect(block?.boxes?.[0]).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
		});

		it('refuses more than the allowance', () => {
			expect(parse('box: Disk @ 0.5 0.2 0.502 0.4').errors).toHaveLength(1);
		});

		it('refuses a box that clamping leaves with no width', () => {
			expect(parse('box: Disk @ 1 0.2 0.0005 0.4').errors).toHaveLength(1);
		});
	});
});

describe('hide: all | one', () => {
	it('reads hide: all and hide: one', () => {
		expect(parse('hide: all\nbox: CPU').block?.hide).toBe('all');
		expect(parse('box: CPU\nhide: one').block?.hide).toBe('one');
	});

	it('reports any other value and keeps the default', () => {
		const { block, errors } = parse('hide: some');
		expect(errors).toEqual([{ line: 2, message: 'Write "hide: all" or "hide: one".' }]);
		expect(block).not.toHaveProperty('hide');
	});

	it('takes the first hide line and reports a second', () => {
		const { block, errors } = parse('hide: all\nhide: one');
		expect(errors).toEqual([{ line: 3, message: 'Write "hide:" only once under @occlusion.' }]);
		expect(block?.hide).toBe('all');
	});
});

describe('building an image note with placed boxes', () => {
	it('placed boxes get IDs and make one card each; unplaced labels make none', () => {
		const output = build(
			'@deck A\n@occlusion a.png\nhide: all\nbox: CPU\nbox: Disk @ 0.1 0.1 0.2 0.2\nbox: Bus @ 0.5 0.5 0.2 0.2'
		);
		expect(output.errors).toEqual([]);
		const note = output.plan.topics[0]?.notes[0];
		if (note?.content.type !== 'occlusion') throw new Error('expected an image note');
		expect(note.content.unplaced).toEqual(['CPU']);
		expect(note.content.hide).toBe('all');
		const boxes = note.content.boxes ?? [];
		expect(boxes.map((box) => box.label)).toEqual(['Disk', 'Bus']);
		expect(new Set(boxes.map((box) => box.id)).size).toBe(2);
		expect(note.cards.map((card) => card.variant)).toEqual(boxes.map((box) => `box:${box.id}`));
		expect(note.cards[0]?.path).toEqual(['occlusionBank', 'occlusionDrag', 'occlusionType']);
	});

	it('an image note with only labels still has no cards', () => {
		const note = build('@deck A\n@occlusion a.png\nbox: CPU').plan.topics[0]?.notes[0];
		expect(note?.cards).toEqual([]);
	});
});
