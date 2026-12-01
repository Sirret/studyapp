/**
 * Where a Menu's list opens (DESIGN §7 "Menu"): under its "…" button, right edges lined up; above
 * the button when there's more room there and the list doesn't fit below; left edges lined up when
 * the list would run off the left side. Values are CSS px for a `position: fixed` element; the gap
 * to the button is the list's own margin.
 * @see docs/DESIGN.md §7 Menu
 */

/** One action in a Menu. */
export interface MenuItem {
	id: string;
	label: string;
	onselect: () => void;
	disabled?: boolean;
}

export interface Box {
	top: number;
	bottom: number;
	left: number;
	right: number;
}

export interface Size {
	width: number;
	height: number;
}

/** One side of each pair is set (a number); the other is `null` (CSS `auto`). */
export interface MenuPlacement {
	top: number | null;
	bottom: number | null;
	left: number | null;
	right: number | null;
}

/** Places a menu of `menu` size next to a button at `button`, inside a `viewport`. */
export function menuPosition(button: Box, menu: Size, viewport: Size): MenuPlacement {
	const below = viewport.height - button.bottom;
	const above = button.top;
	const up = menu.height > below && above > below;
	const leftAligned = button.right - menu.width < 0;
	return {
		top: up ? null : button.bottom,
		bottom: up ? viewport.height - button.top : null,
		left: leftAligned ? button.left : null,
		right: leftAligned ? null : viewport.width - button.right
	};
}
