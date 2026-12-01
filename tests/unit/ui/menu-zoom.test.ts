import { describe, expect, it } from 'vitest';
import { ZOOM } from '#lib/config/defaults.ts';
import { menuPosition } from '#lib/ui/components/menu-position.ts';
import { clampZoom, pinchZoom, stepZoom, zoomLabel } from '#lib/ui/components/zoom.ts';

/** DESIGN §7 "Menu" and "ZoomFrame": pure placement and zoom helpers. */
const VIEWPORT = { width: 360, height: 740 };
const MENU = { width: 200, height: 180 };
const button = (top: number, left: number) => ({ top, bottom: top + 44, left, right: left + 44 });

describe('menuPosition', () => {
	it('opens under the button with the right edges lined up', () => {
		expect(menuPosition(button(100, 300), MENU, VIEWPORT)).toEqual({
			top: 144,
			bottom: null,
			left: null,
			right: 16
		});
	});

	it('opens above when it does not fit below and there is more room above', () => {
		const place = menuPosition(button(650, 300), MENU, VIEWPORT);
		expect(place.top).toBeNull();
		expect(place.bottom).toBe(90);
	});

	it('stays below when it does not fit either way but below has more room', () => {
		const place = menuPosition(button(100, 300), { width: 200, height: 700 }, VIEWPORT);
		expect(place.top).toBe(144);
		expect(place.bottom).toBeNull();
	});

	it('lines up the left edges when the list would run off the left side', () => {
		const place = menuPosition(button(100, 16), MENU, VIEWPORT);
		expect(place.left).toBe(16);
		expect(place.right).toBeNull();
	});
});

describe('zoom', () => {
	it('clamps to the range and treats nonsense as fit', () => {
		expect(clampZoom(0.2)).toBe(ZOOM.min);
		expect(clampZoom(99)).toBe(ZOOM.max);
		expect(clampZoom(Number.NaN)).toBe(ZOOM.min);
	});

	it('steps on the grid and stops at the ends', () => {
		expect(stepZoom(ZOOM.min, 1)).toBe(ZOOM.min + ZOOM.step);
		expect(stepZoom(ZOOM.min, -1)).toBe(ZOOM.min);
		expect(stepZoom(ZOOM.max, 1)).toBe(ZOOM.max);
		expect(stepZoom(ZOOM.max, -1)).toBe(ZOOM.max - ZOOM.step);
	});

	it('snaps an off-grid zoom (after a pinch) to the next step in the pressed direction', () => {
		const between = ZOOM.min + ZOOM.step * 0.6;
		expect(stepZoom(between, 1)).toBe(ZOOM.min + ZOOM.step);
		expect(stepZoom(between, -1)).toBe(ZOOM.min);
	});

	it('pinches by the change in finger distance, inside the range', () => {
		expect(pinchZoom(1, 100, 150)).toBe(1.5);
		expect(pinchZoom(2, 100, 50)).toBe(ZOOM.min);
		expect(pinchZoom(2, 100, 1000)).toBe(ZOOM.max);
		expect(pinchZoom(1.5, 0, 50)).toBe(1.5);
	});

	it('reads as a whole percentage', () => {
		expect(zoomLabel(1)).toBe('100%');
		expect(zoomLabel(1.5)).toBe('150%');
		expect(zoomLabel(1.234)).toBe('123%');
	});
});
