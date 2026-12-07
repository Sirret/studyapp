import type { Card } from '#lib/db/schemas/card.ts';
import type { EventId } from '#lib/db/schemas/common.ts';
import type { Note } from '#lib/db/schemas/note.ts';
import type { TypeSpec } from '#lib/engine/exercise-spec.ts';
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
