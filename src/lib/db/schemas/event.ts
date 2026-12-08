import { z } from 'zod';
import {
	CardIdSchema,
	DeviceIdSchema,
	EventIdSchema,
	ExerciseKindSchema,
	ModeSchema,
	NoteIdSchema,
	SessionIdSchema,
	WeightSchema
} from './common.ts';

const EventBaseSchema = z.object({
	id: EventIdSchema,
	ts: z.number(),
	deviceId: DeviceIdSchema,
	seq: z.number().int().positive(),
	/** Minutes east of UTC on the device when logged; absent on older events. @see DATA_MODEL §3.6 */
	tzOffsetMin: z.number().int().min(-840).max(840).optional()
});

/**
 * The append-only history, as a union on `type`.
 *
 * @see DATA_MODEL §3.6
 */
export const StudyEventSchema = z.discriminatedUnion('type', [
	EventBaseSchema.extend({
		type: z.literal('review'),
		cardId: CardIdSchema,
		sessionId: SessionIdSchema,
		mode: ModeSchema,
		kind: ExerciseKindSchema,
		weight: WeightSchema,
		firstAttempt: z.boolean(),
		correct: z.boolean(),
		responseMs: z.number().min(0),
		chosen: z.string().optional(),
		chosenFromCardId: CardIdSchema.optional(),
		credited: z.boolean(),
		/** The card's criterion count in this session after this answer (BUILD_PLAN §6.3). */
		required: z.number().int().min(1).optional(),
		/** A hint was used. A hinted correct is rated Hard for FSRS and never counts toward the criterion. @see BUILD_PLAN §6.3 */
		hinted: z.boolean().optional(),
		/** How the answer was graded (typed only). Absence = exact. @see BUILD_PLAN §5.1 */
		verdictKind: z.enum(['exact', 'fuzzy', 'ideaUnit', 'listN']).optional()
	}),
	EventBaseSchema.extend({
		type: z.literal('pretest'),
		cardId: CardIdSchema,
		sessionId: SessionIdSchema,
		skipped: z.boolean(),
		responseMs: z.number().min(0)
	}),
	EventBaseSchema.extend({
		type: z.literal('selfRated'),
		noteId: NoteIdSchema,
		cardId: CardIdSchema.optional(),
		sessionId: SessionIdSchema,
		kind: z.enum(['flip', 'explainIt', 'blurt', 'redraw', 'exampleStudy']),
		checked: z.array(z.string()).optional(),
		missedCardIds: z.array(CardIdSchema).optional(),
		rating: z.enum(['again', 'hard', 'good']).optional()
	}),
	EventBaseSchema.extend({
		type: z.literal('acceptAdded'),
		noteId: NoteIdSchema,
		variant: z.string(),
		value: z.string(),
		reviewEventId: EventIdSchema.optional()
	}),
	/** Skip: the card left the session unanswered. Not an answer: replay ignores it. @see DATA_MODEL §3.6 */
	EventBaseSchema.extend({
		type: z.literal('skip'),
		cardId: CardIdSchema,
		sessionId: SessionIdSchema,
		mode: ModeSchema
	}),
	/** "I was right" on a list or idea-unit answer: the named review counts as correct. @see DATA_MODEL §3.6 */
	EventBaseSchema.extend({
		type: z.literal('markedRight'),
		cardId: CardIdSchema,
		reviewEventId: EventIdSchema
	})
]);
export type StudyEvent = z.infer<typeof StudyEventSchema>;
export type ReviewEvent = Extract<StudyEvent, { type: 'review' }>;

/** Omit that keeps a union a union. */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** What a caller supplies; the repository adds `id`, `ts`, `deviceId`, `seq` and `tzOffsetMin`. */
export type NewStudyEvent = DistributiveOmit<
	StudyEvent,
	'id' | 'ts' | 'deviceId' | 'seq' | 'tzOffsetMin'
>;
