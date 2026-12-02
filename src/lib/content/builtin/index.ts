/**
 * The built-in courses: the student's own course packs (Import v2 replies, and images they drew
 * themselves), shipped with the app so a fresh install on any device can add them with one tap.
 * Each is added through the real import pipeline, as if pasted with its images attached.
 *
 * Only lazy code imports this module: each text is its own chunk (`?raw`), and the images are
 * files Vite serves under the base path and the service worker precaches (CLAUDE.md rule 9).
 *
 * @see BUILD_PLAN Decisions log "Built-in courses: my own packs, real import pipeline, added on request"
 */
export interface BuiltinCourse {
	/** Stable across releases: kv `builtinCourses` maps it to the course it made. */
	id: string;
	/** The course's name on the shelf. */
	title: string;
	/** One short line for the "Add my courses" sheet. */
	description: string;
	loadText: () => Promise<string>;
	/** The image files the text's `@occlusion` and `@diagram … source:` lines name. */
	images: readonly string[];
}

export const BUILTIN_COURSES: readonly BuiltinCourse[] = [
	{
		id: 'infosec',
		title: 'Information Security',
		description: 'Information Security and Ethical Hacking · 7 topics',
		loadText: async () => (await import('./infosec_v2_1.txt?raw')).default,
		images: []
	},
	{
		id: 'datacoms',
		title: 'Data Communications',
		description: 'Data Communication and Computer Networks · 5 topics',
		loadText: async () => (await import('./datacoms_v2.txt?raw')).default,
		images: []
	},
	{
		id: 'database2',
		title: 'Database Systems II',
		description: 'Indexes, B+ trees, queries, normalization, transactions · 7 topics',
		loadText: async () => (await import('./database2_builtin.txt?raw')).default,
		images: ['sparse_index_drawn.png', 'bplus_tree_n4.png', 'bplus_tree_n6.png', 'btree_n4.png']
	}
];

/** Served URLs (with the base path) of the bundled images, by file name. */
const IMAGE_URLS: Readonly<Record<string, string>> = Object.fromEntries(
	Object.entries(
		import.meta.glob<string>('./images/*.png', { eager: true, query: '?url', import: 'default' })
	).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])
);

/** Where a bundled image is served, or `undefined` when no such file ships. */
export function builtinImageUrl(name: string): string | undefined {
	return IMAGE_URLS[name];
}
