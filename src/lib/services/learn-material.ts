import type { Card } from '#lib/db/schemas/card.ts';
import type { CardId, ChunkId, NoteId } from '#lib/db/schemas/common.ts';
import type { Chunk, Topic } from '#lib/db/schemas/course.ts';
import type { StudyEvent } from '#lib/db/schemas/event.ts';
import type { Note } from '#lib/db/schemas/note.ts';
import { clozeAnswers } from '#lib/engine/cardgen.ts';
import { currentKind } from '#lib/engine/exercise-kinds.ts';
import { titleOf } from '#lib/engine/exercise-prompts.ts';
import type { LearnCard, LearnSection, LearnStep, MeetNote } from '#lib/engine/learn-flow.ts';
import { splitParagraphs, splitSentences } from '#lib/engine/paragraphs.ts';
import { isReview } from './study-answer.ts';
import type { AddedSectionView, LearnScreen, MeetTermView } from './learn-types.ts';

/**
 * LearnService's pure parts: the engine inputs built from stored records, and the screens built
 * from the engine's steps.
 *
 * @see SESSION_NOTES §C; Decisions log "Phase 8.6 Q6", "Q8"
 */

/** Sections in Learn order input: topics by `order`, each topic's chunks by `order`. */
export function learnSections(topics: readonly Topic[], chunks: readonly Chunk[]): LearnSection[] {
	return [...topics]
		.sort((a, b) => a.order - b.order)
		.flatMap((topic) =>
			chunks
				.filter((chunk) => chunk.topicId === topic.id)
				.sort((a, b) => a.order - b.order)
				.map((chunk) => ({
					chunkId: chunk.id,
					topicId: topic.id,
					added: chunk.added === true,
					words: chunk.words
				}))
		);
}

/** A card as Learn sees it: its place, its current kind and its latest answer. */
export function learnCards(
	cards: readonly Card[],
	notes: ReadonlyMap<NoteId, Note>,
	events: readonly StudyEvent[]
): LearnCard[] {
	const latest = new Map<CardId, { correct: boolean; ts: number; seq: number }>();
	for (const event of events.filter(isReview)) {
		const seen = latest.get(event.cardId);
		if (!seen || event.seq > seen.seq) {
			latest.set(event.cardId, { correct: event.correct, ts: event.ts, seq: event.seq });
		}
	}
	return cards.flatMap((card) => {
		const note = notes.get(card.noteId);
		if (!note) return [];
		const last = latest.get(card.id);
		return [
			{
				id: card.id,
				noteId: card.noteId,
				topicId: note.topicId,
				chunkId: note.chunkId ?? null,
				kind: currentKind(card.path, card.pathStep, card.accuracy),
				lastCorrect: last?.correct ?? null,
				lastSeenAt: last?.ts ?? null,
				figure: note.type === 'diagram' || note.type === 'occlusion'
			}
		];
	});
}

/** The term a note offers Meet the terms, or null for other note types. */
function termOf(note: Note): { term: string; meaning: string; list: boolean } | null {
	switch (note.type) {
		case 'keyterm':
			return { term: note.payload.term, meaning: note.payload.meaning, list: false };
		case 'fact':
			return {
				term: note.payload.term,
				meaning: note.payload.definition,
				list: !!note.payload.list
			};
		case 'scenario':
			return { term: note.payload.answer, meaning: note.payload.situation, list: false };
		default:
			return null;
	}
}

/** The notes Meet the terms can use (keyterm, fact, scenario), in the given order. */
export function meetNotes(notes: readonly Note[]): MeetNote[] {
	return notes.flatMap((note) => {
		const term = termOf(note);
		if (!term) return [];
		const { type } = note;
		return [{ id: note.id, chunkId: note.chunkId ?? null, type, term: term.term, list: term.list }];
	});
}

/** Sections that count as read in Learn: any of their cards has an acquisition review or skip. @see WIP step 6; Decisions log "Skip: leaves the session, no grade, no FSRS change" */
export function readSections(
	cards: readonly LearnCard[],
	events: readonly StudyEvent[]
): Set<ChunkId> {
	// A skip in Learn counts like an answer, so a skipped card never blocks the section.
	const answered = new Set(
		events.flatMap((e) =>
			(e.type === 'review' || e.type === 'skip') && e.mode === 'acquisition' ? [e.cardId] : []
		)
	);
	return new Set(
		cards.flatMap((card) => (card.chunkId && answered.has(card.id) ? [card.chunkId] : []))
	);
}

/** Everything a screen may show, looked up by id. */
export interface ScreenSource {
	topic: Topic;
	chunks: ReadonlyMap<ChunkId, Chunk>;
	notes: ReadonlyMap<NoteId, Note>;
	cards: readonly LearnCard[];
}

function meetTermView(source: ScreenSource, noteId: NoteId, exampleId?: NoteId): MeetTermView[] {
	const note = source.notes.get(noteId);
	const term = note && termOf(note);
	if (!term) return [];
	const example = exampleId ? source.notes.get(exampleId) : undefined;
	const situation = example?.type === 'scenario' ? example.payload.situation : null;
	return [{ noteId, term: term.term, meaning: term.meaning, example: situation }];
}

/** A leading "In <subject>, " that prompts often start with ("In security, risk is …"). */
const SUBJECT_PREFIX = /^in\s+[^,]{1,60},\s*/iu;

/**
 * The words the reader underlines and lists for a section, from its notes in order: key-term and
 * fact terms (a leading "In <subject>, " removed), a fact's starred key words, and cloze answers.
 * Each once, compared without case; `markSection` underlines their first appearance in the text
 * (whole words, any case).
 *
 * @see Decisions log "UX fix: reader key terms"
 */
export function sectionTerms(notes: readonly Pick<Note, 'type' | 'payload'>[]): string[] {
	const found = (notes as Note[]).flatMap((note): string[] => {
		switch (note.type) {
			case 'keyterm':
				return [note.payload.term];
			case 'fact':
				return [note.payload.term, ...(note.payload.keyWords ?? [])];
			case 'cloze':
				return clozeAnswers(note.payload.text);
			default:
				return [];
		}
	});
	const seen = new Set<string>();
	return found
		.map((term) => term.replace(SUBJECT_PREFIX, '').trim())
		.filter((term) => {
			const key = term.toLowerCase();
			if (term === '' || seen.has(key)) return false;
			seen.add(key);
			return true;
		});
}

/**
 * A reader section's key terms: from its own notes whose topic is the section's topic; a section
 * with none uses its topic's terms, never the course's. The topic check guards courses imported
 * before the re-import fix (re-importing them fixes them fully).
 *
 * @see Decisions log "UX pass Q10"; docs/UX_FIX_PASS.md Part E
 */
export function readerTerms(source: ScreenSource, chunkId: ChunkId): string[] {
	const topicId = source.chunks.get(chunkId)?.topicId ?? source.topic.id;
	const ofTopic = [...source.notes.values()].filter((note) => note.topicId === topicId);
	const own = sectionTerms(ofTopic.filter((note) => note.chunkId === chunkId));
	return own.length > 0 ? own : sectionTerms(ofTopic);
}

function readScreen(source: ScreenSource, chunkId: ChunkId): LearnScreen {
	const chunk = source.chunks.get(chunkId);
	const terms = readerTerms(source, chunkId);
	return {
		step: 'read',
		chunkId,
		title: chunk?.title ?? null,
		// Long paragraphs split for reading; the stored text never changes (Decisions "UX pass 2d paragraphs").
		text: splitParagraphs(chunk?.text ?? '').result.join('\n\n'),
		tip: chunk?.tip ?? null,
		terms,
		generated: chunk?.source === 'generated',
		session: false
	};
}

function addedSection(source: ScreenSource, chunkId: ChunkId): AddedSectionView {
	const chunk = source.chunks.get(chunkId);
	const cards = source.cards.filter((c) => c.chunkId === chunkId);
	const noteIds = new Set(cards.map((c) => c.noteId));
	const notes = [...noteIds].flatMap((noteId) => {
		const note = source.notes.get(noteId);
		return note ? [{ noteId, title: titleOf(note) }] : [];
	});
	return {
		chunkId,
		title: chunk?.title ?? null,
		text: chunk?.text ?? '',
		cardIds: cards.map((c) => c.id),
		notes
	};
}

/** The screen for one engine step. */
export function screenOf(source: ScreenSource, step: LearnStep): LearnScreen {
	switch (step.step) {
		case 'summary':
			return {
				step: 'summary',
				at: step.at,
				lines: splitSentences(source.topic.summary ?? '').result,
				session: false
			};
		case 'meetTerms': {
			const { noteIds, examples } = step.terms;
			const terms = noteIds.flatMap((id) => meetTermView(source, id, examples[id]));
			return { step: 'meetTerms', chunkId: step.chunkId, terms, session: true };
		}
		case 'read':
			return readScreen(source, step.chunkId);
		case 'questions':
			return {
				step: 'questions',
				chunkId: step.chunkId,
				cards: step.cardIds.length,
				session: true
			};
		case 'lookBack':
			return { step: 'lookBack', chunkId: step.chunkId, session: true };
		case 'figures':
			return { step: 'figures', cards: step.cardIds.length, session: true };
		case 'mixedQuiz':
			return { step: 'mixedQuiz', cards: step.cardIds.length, session: true };
		case 'added':
			return {
				step: 'added',
				sections: step.chunkIds.map((id) => addedSection(source, id)),
				session: false
			};
	}
}
