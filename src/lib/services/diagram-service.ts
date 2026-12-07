import type { ContentStore } from '#lib/db/repos/content-store.ts';
import type { ChunkId, CourseId, MediaId, NoteId, TopicId } from '#lib/db/schemas/common.ts';
import type { Note } from '#lib/db/schemas/note.ts';
import {
	buildFromDraft,
	draftFromDiagram,
	type DiagramDraft,
	type DraftProblem
} from '#lib/engine/diagram-draft.ts';
import { mergeDiagram, renameNode, type DiagramStructure } from '#lib/engine/diagram-edit.ts';
import type { DiagramLayout } from '#lib/engine/diagram-layout.ts';
import { generateCards } from '#lib/engine/cardgen.ts';
import {
	formatDiagram,
	parseDiagramText,
	type DiagramTextError
} from '#lib/import/diagram-parser.ts';
import type { Logger } from '#lib/log/logger.ts';
import type { Result } from '#lib/util/result.ts';
import { previewDiagram, type DiagramPreview } from './figure-edit.ts';
import { draftNewNote, type NoteRegenWriter } from './note-regen.ts';
import { saveErrorMessage } from './storage-guard.ts';

const LOG_AREA = 'diagram';

type DiagramNote = Extract<Note, { type: 'diagram' }>;
type DiagramKind = DiagramStructure['kind'];

export type { DiagramLayout, DiagramPreview, DiagramTextError };

/**
 * Why a diagram save failed: a message, the text lines that couldn't be read and the rows that
 * need fixing (each empty when not the cause).
 */
export interface DiagramSaveError {
	message: string;
	lines: DiagramTextError[];
	problems?: DraftProblem[];
}

/** A diagram note as the editor opens it. */
export interface DiagramDoc {
	noteId: NoteId;
	courseId: CourseId;
	topicId: TopicId;
	kind: DiagramKind;
	name: string;
	/** The diagram in the import grammar, for the text editor. */
	text: string;
	/** The current nodes, for the rename list (renaming keeps the ID). */
	nodes: { id: string; label: string }[];
	/** The diagram as rows, for the rows editor (UX pass Q13). */
	draft: DiagramDraft;
	sourceMediaId?: MediaId;
}

const unreadable = (lines: DiagramTextError[]): Result<never, DiagramSaveError> => ({
	ok: false,
	error: { message: 'Some lines could not be read.', lines }
});

const unfinished = (problems: DraftProblem[]): Result<never, DiagramSaveError> => ({
	ok: false,
	error: {
		message: problems.length === 1 ? (problems[0]?.message ?? '') : 'Some rows need fixing.',
		lines: [],
		problems
	}
});

/**
 * The diagram editor's service (text first): open a diagram note as text, preview an edit,
 * save it keeping node IDs by label and arrow IDs by (from, to) so unchanged parts keep their
 * cards, rename a node keeping its ID, and make a new diagram note.
 *
 * @see BUILD_PLAN §7.2; Decisions log "Phase 6 Q4", "Phase 6 Q5"
 */
export class DiagramService {
	constructor(
		private readonly store: ContentStore,
		private readonly writer: NoteRegenWriter,
		private readonly newId: () => string,
		private readonly logger: Logger
	) {}

	/** The note as text, or `null` when it is gone or not a diagram. */
	async load(noteId: NoteId): Promise<DiagramDoc | null> {
		const note = await this.store.notes.get(noteId);
		if (note?.type !== 'diagram') return null;
		const { kind, name, nodes, sourceMediaId } = note.payload;
		return {
			noteId: note.id,
			courseId: note.courseId,
			topicId: note.topicId,
			kind,
			name,
			text: formatDiagram(note.payload),
			nodes: nodes.map(({ id, label }) => ({ id, label })),
			draft: draftFromDiagram(note.payload),
			...(sourceMediaId ? { sourceMediaId } : {})
		};
	}

	/** What `text` would draw, writing nothing; preview IDs are throwaway. */
	preview(kind: DiagramKind, text: string): DiagramPreview {
		return previewDiagram(kind, text);
	}

	/** Saves edited text; any unreadable line saves nothing. */
	async saveText(
		noteId: NoteId,
		text: string
	): Promise<Result<{ cards: number }, DiagramSaveError>> {
		const note = await this.store.notes.get(noteId);
		if (note?.type !== 'diagram') return failed('This diagram no longer exists.');
		const { parsed, errors } = parseDiagramText(note.payload.kind, text);
		if (!parsed) return unreadable(errors);
		const { result, trace } = mergeDiagram(note.payload, parsed, note.payload.name, this.newId);
		this.logger.info(LOG_AREA, 'diagram text merged', { noteId, trace });
		return this.write(note, result);
	}

	/**
	 * Saves the rows editor's draft: rows keep their node IDs (a rename keeps its cards), arrows
	 * keep theirs by (from, to). A draft with problems saves nothing.
	 *
	 * @see UX_FIX_PASS B10; Decisions log "UX pass Q13", "UX pass 2f diagram rows"
	 */
	async saveDraft(
		noteId: NoteId,
		draft: DiagramDraft
	): Promise<Result<{ cards: number }, DiagramSaveError>> {
		const note = await this.store.notes.get(noteId);
		if (note?.type !== 'diagram') return failed('This diagram no longer exists.');
		if (draft.kind !== note.payload.kind) return failed('This diagram changed kind; reopen it.');
		const built = buildFromDraft(note.payload, draft, note.payload.name, this.newId);
		if (!built.ok) return unfinished(built.error);
		this.logger.info(LOG_AREA, 'diagram rows merged', { noteId, trace: built.value.trace });
		return this.write(note, built.value.result);
	}

	/** Renames one node, keeping its ID and so its cards. */
	async rename(
		noteId: NoteId,
		nodeId: string,
		label: string
	): Promise<Result<{ cards: number }, DiagramSaveError>> {
		const note = await this.store.notes.get(noteId);
		if (note?.type !== 'diagram') return failed('This diagram no longer exists.');
		const renamed = renameNode(note.payload, nodeId, label);
		if (!renamed.ok) return failed(renamed.error);
		return this.write(note, renamed.value);
	}

	/** A new diagram note at the end of the topic, from its name, kind and text. */
	async create(
		topicId: TopicId,
		chunkId: ChunkId | null,
		input: { kind: DiagramKind; name: string; text: string }
	): Promise<Result<NoteId, DiagramSaveError>> {
		return this.createWith(topicId, chunkId, input.name, (name) => {
			const { parsed, errors } = parseDiagramText(input.kind, input.text);
			if (!parsed) return unreadable(errors);
			return { ok: true, value: mergeDiagram(null, parsed, name, this.newId).result };
		});
	}

	/** A new diagram note at the end of the topic, from its name and the rows editor's draft. */
	async createFromDraft(
		topicId: TopicId,
		chunkId: ChunkId | null,
		input: { name: string; draft: DiagramDraft }
	): Promise<Result<NoteId, DiagramSaveError>> {
		return this.createWith(topicId, chunkId, input.name, (name) => {
			const built = buildFromDraft(null, input.draft, name, this.newId);
			return built.ok ? { ok: true, value: built.value.result } : unfinished(built.error);
		});
	}

	private async createWith(
		topicId: TopicId,
		chunkId: ChunkId | null,
		rawName: string,
		build: (name: string) => Result<DiagramStructure, DiagramSaveError>
	): Promise<Result<NoteId, DiagramSaveError>> {
		const topic = await this.store.topics.get(topicId);
		if (!topic) return failed('This topic no longer exists.');
		const name = rawName.trim();
		if (name === '') return failed('A diagram needs a name.');
		const built = build(name);
		if (!built.ok) return built;
		const deviceId = await this.store.getDeviceId();
		const content = { type: 'diagram' as const, payload: built.value as DiagramNote['payload'] };
		const note = await draftNewNote(this.store, topic, chunkId, content, deviceId);
		const { result: specs } = generateCards(content);
		const cards = specs.map((spec) =>
			this.store.cards.draft(
				{ noteId: note.id, courseId: topic.courseId, ...spec, suspended: false },
				deviceId
			)
		);
		try {
			await this.store.putBatch({ notes: [note], cards });
		} catch (error) {
			return failed(saveErrorMessage(error, 'Could not save this diagram.'));
		}
		this.logger.info(LOG_AREA, 'diagram note added', { noteId: note.id, cards: cards.length });
		return { ok: true, value: note.id };
	}

	private async write(
		note: DiagramNote,
		diagram: DiagramStructure
	): Promise<Result<{ cards: number }, DiagramSaveError>> {
		const content = { type: 'diagram' as const, payload: diagram as DiagramNote['payload'] };
		const saved = await this.writer.save(note, content, { area: LOG_AREA });
		return saved.ok ? saved : failed(saved.error);
	}
}

function failed(message: string): Result<never, DiagramSaveError> {
	return { ok: false, error: { message, lines: [] } };
}
