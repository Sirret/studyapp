import { describe, expect, it } from 'vitest';
import type { CourseId, FolderId } from '#lib/db/schemas/common.ts';
import {
	dropOnto,
	folderProblemText,
	localDate,
	matchesTitle,
	movesFor,
	shelfBooks,
	shelfSections,
	sortBooks,
	type ShelfBook,
	type ShelfViewOptions
} from '#lib/ui/shelf/shelf-view.ts';

const id = (value: string) => value as CourseId;
const book = (key: string, name: string, examDate?: string, updatedAt = 0): ShelfBook => ({
	id: id(key),
	name,
	examDate,
	updatedAt
});

const NET = book('net', 'Networking', '2026-12-20', 10);
const DB = book('db', 'Databases', '2026-12-08', 20);
const OS = book('os', 'Operating systems', undefined, 30);
const BOOKS = [NET, DB, OS];

const OPTIONS: ShelfViewOptions = {
	sort: 'exam',
	query: '',
	today: '2026-12-05',
	lastSession: new Map(),
	order: [id('os'), id('net'), id('db')]
};

const names = (books: readonly ShelfBook[]) => books.map((b) => b.name);

describe('matchesTitle', () => {
	it('ignores case and accents and needs every word', () => {
		expect(matchesTitle('Réseaux et Systèmes', 'reseaux SYST')).toBe(true);
		expect(matchesTitle('Networking', 'net work')).toBe(true);
		expect(matchesTitle('Networking', 'net data')).toBe(false);
	});

	it('a blank query matches everything', () => {
		expect(matchesTitle('Networking', '   ')).toBe(true);
	});
});

describe('sortBooks', () => {
	it('Nearest exam: soonest exam first, no exam last', () => {
		expect(names(sortBooks(BOOKS, OPTIONS))).toStrictEqual([
			'Databases',
			'Networking',
			'Operating systems'
		]);
	});

	it('Recent: the later of the last change and the last session first', () => {
		const lastSession = new Map([[id('net'), 99]]);
		expect(names(sortBooks(BOOKS, { ...OPTIONS, sort: 'recent', lastSession }))).toStrictEqual([
			'Networking',
			'Operating systems',
			'Databases'
		]);
	});

	it('A–Z by name, My order by the stored order', () => {
		expect(names(sortBooks(BOOKS, { ...OPTIONS, sort: 'name' }))).toStrictEqual([
			'Databases',
			'Networking',
			'Operating systems'
		]);
		expect(names(sortBooks(BOOKS, { ...OPTIONS, sort: 'mine' }))).toStrictEqual([
			'Operating systems',
			'Networking',
			'Databases'
		]);
	});
});

describe('shelfSections', () => {
	const folder = (key: string, name: string, ids: string[]) => ({
		id: key as FolderId,
		name,
		courseIds: ids.map(id)
	});
	const shelf = {
		folders: [folder('f1', 'Year 2', ['net', 'db']), folder('f2', 'Empty', [])],
		unfiled: [id('os')]
	};

	it('one shelf per folder in stored order, then All courses; books in the chosen sort', () => {
		const sections = shelfSections(BOOKS, shelf, OPTIONS);
		expect(sections.map((s) => [s.title, names(s.books), s.total, s.shown])).toStrictEqual([
			['Year 2', ['Databases', 'Networking'], 2, true],
			['Empty', [], 0, true],
			['All courses', ['Operating systems'], 1, true]
		]);
		expect(sections.at(-1)?.folderId).toBeNull();
	});

	it('a course in two folders is on both shelves', () => {
		const both = { ...shelf, folders: [...shelf.folders, folder('f3', 'Exams', ['db'])] };
		const sections = shelfSections(BOOKS, both, OPTIONS);
		expect(sections.filter((s) => s.books.some((b) => b.id === DB.id))).toHaveLength(2);
	});

	it('All courses is hidden when every course is in a folder', () => {
		const filed = { folders: shelf.folders, unfiled: [] };
		expect(shelfSections(BOOKS, filed, OPTIONS).at(-1)?.shown).toBe(false);
	});

	it('while searching, only sections with a match show; totals ignore the search', () => {
		const sections = shelfSections(BOOKS, shelf, { ...OPTIONS, query: 'data' });
		expect(sections.map((s) => [s.title, names(s.books), s.total, s.shown])).toStrictEqual([
			['Year 2', ['Databases'], 2, true],
			['Empty', [], 0, false],
			['All courses', [], 1, false]
		]);
	});
});

describe('My order moves', () => {
	const order = [id('a'), id('b'), id('c')];

	it('movesFor: no up at the top, no down at the bottom', () => {
		expect(movesFor(order, id('a'))).toStrictEqual({ up: false, down: true });
		expect(movesFor(order, id('b'))).toStrictEqual({ up: true, down: true });
		expect(movesFor(order, id('c'))).toStrictEqual({ up: true, down: false });
		expect(movesFor(order, id('x'))).toStrictEqual({ up: false, down: false });
	});

	it('dropOnto puts the dragged book in the target place, both ways', () => {
		expect(dropOnto(order, id('a'), id('c'))).toStrictEqual(['b', 'c', 'a']);
		expect(dropOnto(order, id('c'), id('a'))).toStrictEqual(['c', 'a', 'b']);
		expect(dropOnto(order, id('b'), id('b'))).toStrictEqual(order);
		expect(dropOnto(order, id('x'), id('a'))).toStrictEqual(order);
	});
});

describe('shelfBooks and folder words', () => {
	it("joins today's plan with reading progress; a null exam date becomes absent", () => {
		const plan = {
			id: id('net'),
			name: 'Networking',
			color: 'night' as const,
			examDate: null,
			daysToExam: null,
			plannedMinutes: null,
			dueCards: 0,
			unitsToLearn: 2,
			readiness: 0
		};
		const reading = { ...plan, examDate: undefined, updatedAt: 7, topics: 2, sections: 4, read: 1 };
		const [joined] = shelfBooks([plan], [reading]);
		expect(joined?.examDate).toBeUndefined();
		expect(joined?.updatedAt).toBe(7);
		expect(joined?.reading?.read).toBe(1);
		expect(shelfBooks([plan], [])[0]?.reading).toBeUndefined();
	});

	it('each refused name has its own sentence', () => {
		const texts = (['empty', 'too-long', 'taken'] as const).map(folderProblemText);
		expect(new Set(texts).size).toBe(3);
		expect(texts[1]).toContain('40');
	});
});

it('localDate is the local calendar day, zero-padded', () => {
	expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});
