import type { CardRepo } from '#lib/db/repos/content-repos.ts';
import type { CardId, ExerciseKind } from '#lib/db/schemas/common.ts';
import type { NewStudyEvent } from '#lib/db/schemas/event.ts';
import type { Session, SessionSnapshot } from '#lib/db/schemas/session.ts';
import { weightOf } from '#lib/engine/exercise-kinds.ts';
import { retrievabilityAt } from '#lib/engine/fsrs.ts';
import type { CurrentItem } from '#lib/engine/queue.ts';
import { startCleanup } from '#lib/engine/session.ts';
import type { AnswerInput, SessionServiceDeps } from './session-service.ts';

/** What must be unchanged for an undo: the queue, backlog, round answers and end. */
export function stateKey(session: Session): string {
	const { queue, backlog, round } = session.snapshot;
	return JSON.stringify([queue, backlog, round.answers, round.index, session.endedAt ?? null]);
}

/** Starts cleanup (`startCleanup`), weakest (lowest retrievability now) first. */
export async function withCleanup(
	deps: Pick<SessionServiceDeps, 'clock' | 'replayConfig' | 'cards'>,
	snapshot: SessionSnapshot
): Promise<SessionSnapshot> {
	const now = deps.clock();
	const config = await deps.replayConfig();
	const ids = Object.keys(snapshot.cards) as CardId[];
	const cards = await Promise.all(ids.map((cardId) => deps.cards.get(cardId)));
	const retrievability: Record<CardId, number> = {};
	ids.forEach((cardId, i) => {
		retrievability[cardId] = retrievabilityAt(cards[i]?.fsrs ?? null, now, config.fsrs);
	});
	return startCleanup(snapshot, retrievability).result;
}

const SELF_RATED_KINDS = ['flip', 'explainIt', 'blurt', 'redraw', 'exampleStudy'] as const;
type SelfRatedKind = (typeof SELF_RATED_KINDS)[number];

function isSelfRated(kind: ExerciseKind): kind is SelfRatedKind {
	return (SELF_RATED_KINDS as readonly ExerciseKind[]).includes(kind);
}

/**
 * The event an answer logs: `selfRated` for the self-rated lane, `pretest` for a pretest, else a
 * review. All three move the queue the same way (as `none` weight for the first two).
 *
 * @see DATA_MODEL §3.6 and Decisions log (Phase 5: self-rated and pretest events)
 */
export async function answerEvent(
	cards: Pick<CardRepo, 'get'>,
	session: Session,
	item: CurrentItem,
	input: AnswerInput,
	required: number
): Promise<NewStudyEvent> {
	const { kind } = input;
	if (kind === 'pretest') {
		return {
			type: 'pretest',
			cardId: item.cardId,
			sessionId: session.id,
			skipped: false,
			responseMs: input.responseMs
		};
	}
	if (!isSelfRated(kind)) return reviewFields(session, item, input, required);
	const card = await cards.get(item.cardId);
	if (!card) throw new Error(`No card ${item.cardId}`);
	return {
		type: 'selfRated',
		noteId: card.noteId,
		cardId: item.cardId,
		sessionId: session.id,
		kind,
		...input.selfRated
	};
}

function reviewFields(
	session: Session,
	item: CurrentItem,
	input: AnswerInput,
	required: number
): NewStudyEvent {
	return {
		type: 'review',
		cardId: item.cardId,
		sessionId: session.id,
		mode: session.mode,
		kind: input.kind,
		weight: input.weight ?? weightOf(input.kind),
		firstAttempt: item.firstAttempt,
		correct: input.correct,
		responseMs: input.responseMs,
		credited: input.credited,
		required,
		...(input.chosen === undefined ? {} : { chosen: input.chosen }),
		...(input.chosenFromCardId === undefined ? {} : { chosenFromCardId: input.chosenFromCardId }),
		...(input.verdictKind ? { verdictKind: input.verdictKind } : {}),
		...(input.hinted ? { hinted: true } : {})
	};
}
