/**
 * The study screen's view of a session, and the exercise types it renders. The UI may not import
 * the engine, so the types it needs are re-exported here.
 *
 * @see BUILD_PLAN §5.1 and §15.1
 */
import type {
	CardId,
	CourseColor,
	EventId,
	MediaId,
	Mode,
	SessionId
} from '#lib/db/schemas/common.ts';
import type { SessionPhase } from '#lib/db/schemas/session.ts';
import type { ExerciseResponse, ExerciseVerdict } from '#lib/engine/exercise-check.ts';
import type { ExerciseSpec } from '#lib/engine/exercise-spec.ts';
import type { RoundSummary } from '#lib/engine/round.ts';

export type {
	ChooseManySpec,
	ChooseSpec,
	ConnectSpec,
	DiagramFigure,
	ExerciseShape,
	ExerciseSpec,
	IdeaUnitSpec,
	Figure,
	ListSpec,
	OcclusionFigure,
	OrderSpec,
	PairSpec,
	PlaceSpec,
	SelfRateSpec,
	SortSpec,
	SpecOption,
	StudySpec,
	TypeSpec
} from '#lib/engine/exercise-spec.ts';
export type { ExerciseResponse, ExerciseVerdict } from '#lib/engine/exercise-check.ts';
export type { RoundSummary } from '#lib/engine/round.ts';
export type { MicroHint } from '#lib/engine/hint.ts';
export type { MediaId, SessionPhase };

/** The card on screen and the exercise built for it. */
export interface StudyItem {
	cardId: CardId;
	exercise: ExerciseSpec;
	/** False during redo-till-right. */
	firstAttempt: boolean;
	phase: SessionPhase;
	dots: { count: number; required: number };
}

/** Everything the study screen shows. `item` and `round` are null once the session ends. */
export interface StudyView {
	sessionId: SessionId;
	mode: Mode;
	course: { id: string; name: string; color: CourseColor };
	phase: SessionPhase;
	ended: boolean;
	item: StudyItem | null;
	round: RoundSummary | null;
	progress: { done: number; total: number };
	/** Once ended: cards practised, how many are now exam-ready or secure, and how many were skipped. */
	summary: { practised: number; ready: number; skipped: number } | null;
}

/** The outcome of an answer: the verdict for feedback, and the session after it. */
export interface StudyAnswer {
	verdict: ExerciseVerdict;
	view: StudyView;
	/** This answer made the card exam-ready or secure (the stamp sound, SESSION_NOTES §D7). */
	becameReady: boolean;
	/** The review event logged, for "I was right"; absent for self-rated and pretest answers. */
	reviewEventId?: EventId;
}

export type { ExerciseResponse as StudyResponse };
