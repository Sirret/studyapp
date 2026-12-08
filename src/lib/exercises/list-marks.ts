import type { ExerciseResponse, ExerciseVerdict } from '#lib/services/study-types.ts';

type Entry = NonNullable<ExerciseVerdict['list']>['entries'][number];

/** How a checked list box shows its mark. */
export interface BoxMark {
	kind: Entry['mark'];
	/** ✓, ~, 2x or ✗. */
	symbol: string;
	/** For screen readers. */
	label: string;
	/** A typo's right spelling (the item it counted as). */
	spelling?: string;
}

const SYMBOLS: Record<Entry['mark'], string> = {
	right: '✓',
	typo: '~',
	duplicate: '2x',
	wrong: '✗'
};

const LABELS: Record<Entry['mark'], string> = {
	right: 'Counted',
	typo: 'Counted, with a typo',
	duplicate: 'Already named, counted once',
	wrong: 'Not on the list'
};

/**
 * A box's mark from its graded entry: ✓ counted, ~ typo (counted; shows the item's spelling), 2x
 * duplicate (counted once), ✗ not a list item.
 *
 * @see Decisions log "Long lists: name N of M; full list optional"
 */
export function markText(entry: Entry, items: readonly string[]): BoxMark {
	const spelling = entry.mark === 'typo' && entry.item !== null ? items[entry.item] : undefined;
	return {
		kind: entry.mark,
		symbol: SYMBOLS[entry.mark],
		label: LABELS[entry.mark],
		...(spelling ? { spelling } : {})
	};
}

/** A typed list's boxes when it opens: those of a response passed in, else `required` empty ones. */
export function startingBoxes(response: ExerciseResponse | null, required: number): string[] {
	const given = response?.shape === 'list' ? response.typed : [];
	return given.length > 0 ? [...given] : Array.from({ length: required }, () => '');
}
