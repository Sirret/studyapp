/**
 * Zoom steps for ZoomFrame (DESIGN §7 "ZoomFrame"): buttons step by `ZOOM.step`, a pinch scales
 * by the change in finger distance, and both stay inside `ZOOM.min`–`ZOOM.max`.
 * @see docs/DESIGN.md §7 ZoomFrame; docs/UX_FIX_PASS.md B10
 */
import { ZOOM } from '#lib/config/defaults.ts';

/** Keeps a zoom inside the allowed range. */
export function clampZoom(zoom: number): number {
	if (!Number.isFinite(zoom)) return ZOOM.min;
	return Math.min(ZOOM.max, Math.max(ZOOM.min, zoom));
}

/**
 * One press of zoom in (`1`) or zoom out (`-1`): to the next step on the step grid, so a pinch to
 * 1.3 then "zoom in" lands on 1.5, not 1.8.
 */
export function stepZoom(zoom: number, direction: 1 | -1): number {
	const steps = (clampZoom(zoom) - ZOOM.min) / ZOOM.step;
	const nearest = Math.round(steps);
	const onGrid = Math.abs(steps - nearest) < 1e-9;
	const base = onGrid ? nearest : direction === 1 ? Math.floor(steps) : Math.ceil(steps);
	return clampZoom(ZOOM.min + (base + direction) * ZOOM.step);
}

/** The zoom during a pinch: the starting zoom scaled by how far the fingers moved apart. */
export function pinchZoom(startZoom: number, startDistance: number, distance: number): number {
	if (startDistance <= 0 || distance <= 0) return clampZoom(startZoom);
	return clampZoom((startZoom * distance) / startDistance);
}

/** The zoom as students read it: "150%". */
export function zoomLabel(zoom: number): string {
	return `${Math.round(clampZoom(zoom) * 100)}%`;
}
