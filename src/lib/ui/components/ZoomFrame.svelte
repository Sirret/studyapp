<!--
	ZoomFrame (DESIGN §7; UX_FIX_PASS B10): a picture with zoom out / zoom in buttons (44 px, named,
	with the zoom as text between them) and a two-finger pinch, for editing on a phone. Zooming
	widens the content (not a transform), so boxes placed by percentage and pointer maths stay
	right; the frame scrolls, keeping its centre in view. One finger still scrolls the frame, and
	two fingers pan it too (for content that keeps one finger for itself, like the image editor).
-->
<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { ZoomIn, ZoomOut } from '@lucide/svelte';
	import { ZOOM } from '#lib/config/defaults.ts';
	import { pinchZoom, stepZoom, zoomLabel } from './zoom.ts';

	let {
		zoom = $bindable<number>(ZOOM.min),
		label = 'Picture',
		children
	}: { zoom?: number; label?: string; children: Snippet } = $props();

	let frame: HTMLDivElement | undefined = $state();
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- pointer bookkeeping, never rendered
	const pointers = new Map<number, { x: number; y: number }>();
	let pinch: { zoom: number; distance: number; mid: { x: number; y: number } } | null = null;

	/** Changes the zoom and keeps the point at the frame's centre where it was. */
	async function rezoom(next: number): Promise<void> {
		if (!frame || next === zoom) return;
		const ratio = next / zoom;
		const cx = frame.scrollLeft + frame.clientWidth / 2;
		const cy = frame.scrollTop + frame.clientHeight / 2;
		zoom = next;
		await tick();
		frame.scrollLeft = cx * ratio - frame.clientWidth / 2;
		frame.scrollTop = cy * ratio - frame.clientHeight / 2;
	}

	function midpoint(): { x: number; y: number } {
		const [a, b] = [...pointers.values()];
		return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : { x: 0, y: 0 };
	}

	function spread(): number {
		const [a, b] = [...pointers.values()];
		return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
	}

	function onpointerdown(event: PointerEvent): void {
		if (event.pointerType !== 'touch') return;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (pointers.size === 2) pinch = { zoom, distance: spread(), mid: midpoint() };
	}

	function onpointermove(event: PointerEvent): void {
		if (!pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (!pinch || !frame) return;
		const mid = midpoint();
		frame.scrollLeft -= mid.x - pinch.mid.x;
		frame.scrollTop -= mid.y - pinch.mid.y;
		pinch.mid = mid;
		void rezoom(pinchZoom(pinch.zoom, pinch.distance, spread()));
	}

	function onpointerend(event: PointerEvent): void {
		pointers.delete(event.pointerId);
		if (pointers.size < 2) pinch = null;
	}
</script>

<div class="zoom-frame">
	<div class="controls">
		<button
			type="button"
			aria-label="Zoom out"
			disabled={zoom <= ZOOM.min}
			onclick={() => rezoom(stepZoom(zoom, -1))}><ZoomOut size={24} aria-hidden={true} /></button
		>
		<span class="level" aria-live="polite">{zoomLabel(zoom)}</span>
		<button
			type="button"
			aria-label="Zoom in"
			disabled={zoom >= ZOOM.max}
			onclick={() => rezoom(stepZoom(zoom, 1))}><ZoomIn size={24} aria-hidden={true} /></button
		>
	</div>
	<div
		bind:this={frame}
		class="frame"
		role="group"
		aria-label={label}
		{onpointerdown}
		{onpointermove}
		onpointerup={onpointerend}
		onpointercancel={onpointerend}
	>
		<div class="content" style:width={`${zoom * 100}%`}>{@render children()}</div>
	</div>
</div>

<style>
	.zoom-frame {
		display: grid;
		gap: var(--gap-xs);
		min-width: 0;
	}

	.controls {
		display: flex;
		align-items: center;
		justify-content: end;
		gap: var(--gap-xs);
	}

	.controls button {
		display: inline-grid;
		place-items: center;
		width: var(--touch-min);
		height: var(--touch-min);
		padding: 0;
		border: var(--border-width) solid var(--outline);
		border-radius: var(--r-full);
		background: var(--surface);
		color: var(--text);
		cursor: pointer;
	}

	.controls button:disabled {
		border-style: dashed;
		color: var(--text-soft);
		cursor: default;
	}

	.controls button:focus-visible {
		outline: var(--focus-width) solid var(--accent);
		outline-offset: var(--focus-offset);
	}

	.level {
		min-width: var(--size-px-48);
		color: var(--text-soft);
		font-size: var(--type-caption-size);
		text-align: center;
	}

	.frame {
		overflow: auto;
		max-height: var(--zoom-frame-max);
		border: var(--hairline) solid var(--line-strong);
		border-radius: var(--r-sm);
		touch-action: pan-x pan-y;
		overscroll-behavior: contain;
	}

	.content {
		min-width: 100%;
	}
</style>
