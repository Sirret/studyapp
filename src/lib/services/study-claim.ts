import type { Card } from '#lib/db/schemas/card.ts';
import type { CardId, EventId } from '#lib/db/schemas/common.ts';
import type { Note } from '#lib/db/schemas/note.ts';
import type { ExerciseSpec, TypeSpec } from '#lib/engine/exercise-spec.ts';
import { checkAccept } from '#lib/engine/grading.ts';
import type { CourseMaterial } from './study-course.ts';
import type { StudyServiceDeps } from './study-deps.ts';

/** The typed exercise just answered, with its card and note. */
export interface AcceptTarget {
	spec: TypeSpec;
	material: CourseMaterial;
	card: Card;
	note: Note;
}

/**
 * "I was right" on a `type` answer: adds the typed text to the card's accept list and logs
 * `acceptAdded`, naming the review (so replay re-judges it) only when the text passes the
 * collision guard.
 *
 * @see BUILD_PLAN §6.10 (accept list) and Decisions log (Phase 5: "I was right")
 */
export async function addAccepted(
	deps: Pick<StudyServiceDeps, 'repos' | 'events' | 'replay'>,
	{ spec, material, card, note }: AcceptTarget,
	input: { typed: string; reviewEventId?: EventId }
): Promise<{ passesGuard: boolean }> {
	const { normalized, passesGuard } = checkAccept(card.id, input.typed, spec.others).result;
	const accept = {
		...note.accept,
		[card.variant]: [...(note.accept[card.variant] ?? []), normalized]
	};
	material.notes.set(note.id, await deps.repos.notes.update(note.id, { accept }));
	const rejudge = passesGuard && input.reviewEventId ? { reviewEventId: input.reviewEventId } : {};
	await deps.events.append({
		type: 'acceptAdded',
		noteId: note.id,
		variant: card.variant,
		value: normalized,
		...rejudge
	});
	await deps.replay.rebuildCards([card.id]);
	return { passesGuard };
}

/**
 * "I was right" on a list or idea-unit answer: a `markedRight` event naming the review (replay then
 * counts it as correct) and the card replayed; nothing joins an accept list. Without a review to
 * name, nothing is written and it doesn't count.
 *
 * @see Decisions log "I was right on every typed format"
 */
export async function markRight(
	deps: Pick<StudyServiceDeps, 'events' | 'replay'>,
	cardId: CardId,
	reviewEventId: EventId | undefined
): Promise<boolean> {
	if (!reviewEventId) return false;
	await deps.events.append({ type: 'markedRight', cardId, reviewEventId });
	await deps.replay.rebuildCards([cardId]);
	return true;
}

/**
 * Whether "I was right" on the answer just checked (`spec`) counts, writing what it needs: `type`
 * through `accept` (the accept list; counts if it passes the collision guard), a typed `list` or
 * `ideaUnit` through `markRight`. Throws for any other shape (nothing typed to claim).
 *
 * @see Decisions log "I was right on every typed format"
 */
export async function claimCounts(
	deps: Pick<StudyServiceDeps, 'events' | 'replay'>,
	spec: ExerciseSpec | undefined,
	input: { typed?: string | undefined; reviewEventId?: EventId | undefined },
	accept: (typed: { typed: string; reviewEventId?: EventId }) => Promise<{ passesGuard: boolean }>
): Promise<boolean> {
	if (spec?.shape === 'type') {
		const rid = input.reviewEventId ? { reviewEventId: input.reviewEventId } : {};
		return (await accept({ typed: input.typed ?? '', ...rid })).passesGuard;
	}
	if (spec?.shape === 'ideaUnit' || (spec?.shape === 'list' && spec.entry === 'type')) {
		return markRight(deps, spec.cardId, input.reviewEventId);
	}
	throw new Error('Nothing typed to claim');
}
