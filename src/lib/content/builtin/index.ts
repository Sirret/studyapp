/**
 * "Try our courses": the sample course and the student's own course packs (Import v2 replies, and
 * images drawn for them), shipped with the app so a fresh install on any device can add the ones it
 * needs. Each is added through the real import pipeline, as if pasted with its images attached.
 *
 * Only lazy code imports this module: each text is its own chunk (`?raw`), and the images are
 * files Vite serves under the base path and the service worker precaches (CLAUDE.md rule 9).
 *
 * @see BUILD_PLAN Decisions log "Built-in courses: my own packs, real import pipeline, added on request",
 * "Try our courses replaces Built-in courses; nothing pre-ticked"
 */
/** Which block of "Try our courses" a course sits in: "Little brother" or "Big brother". */
export type CourseGroup = 'little' | 'big';

export interface BuiltinCourse {
	/** Stable across releases: kv `builtinCourses` maps it to the course it made. */
	id: string;
	/** The course's name on the shelf. */
	title: string;
	/** One short line for the "Try our courses" sheet. */
	description: string;
	/** The block it is listed under. */
	group: CourseGroup;
	loadText: () => Promise<string>;
	/** The image files the text's `@occlusion` and `@diagram … source:` lines name. */
	images: readonly string[];
}

export const BUILTIN_COURSES: readonly BuiltinCourse[] = [
	{
		id: 'sample',
		title: 'Sample: Network security',
		description: 'A short sample course to look around with · 8 topics',
		group: 'big',
		loadText: async () => (await import('../sample-course.ts')).SAMPLE_COURSE_REPLY,
		images: []
	},
	{
		id: 'infosec',
		title: 'Information Security',
		description: 'Information Security and Ethical Hacking · 7 topics',
		group: 'big',
		loadText: async () => (await import('./infosec_v2_1.txt?raw')).default,
		images: []
	},
	{
		id: 'datacoms',
		title: 'Data Communications',
		description: 'Data Communication and Computer Networks · 5 topics',
		group: 'big',
		loadText: async () => (await import('./datacoms_v2.txt?raw')).default,
		images: []
	},
	{
		id: 'database2',
		title: 'Database Systems II',
		description: 'Indexes, B+ trees, queries, normalization, transactions · 7 topics',
		group: 'big',
		loadText: async () => (await import('./database2_builtin.txt?raw')).default,
		images: ['sparse_index_drawn.png', 'bplus_tree_n4.png', 'bplus_tree_n6.png', 'btree_n4.png']
	},
	{
		id: 'web2',
		title: 'Internet and Web Programming II',
		description: 'HTML, CSS, JavaScript, Node, Express and React: one MERN app · 7 topics',
		group: 'big',
		loadText: async () => (await import('./web2_v1.txt?raw')).default,
		images: []
	},
	{
		id: 'sad',
		title: 'Systems Analysis and Design',
		description: 'Stakeholders, feasibility, requirements, methodologies, FDDs and DFDs · 6 topics',
		group: 'big',
		loadText: async () => (await import('./sad_v1.txt?raw')).default,
		images: ['fdd_course_admin.png', 'dfd_steps_grid.png', 'dfd_symbols.png', 'sales_order_dfd.png']
	},
	{
		id: 'dataeng',
		title: 'Data Engineering',
		description:
			'Data types, data mining, CRISP-DM, data science, pipelines and warehouses · 6 topics',
		group: 'big',
		loadText: async () => (await import('./de_v1.txt?raw')).default,
		images: []
	},
	{
		id: 'science',
		title: 'Basic Science',
		description:
			'Science basics for younger students: branches of science, the scientific method, lab apparatus, living things and classification · 6 topics',
		group: 'little',
		loadText: async () => (await import('./science_v1.txt?raw')).default,
		images: ['apparatus_1.png', 'apparatus_2.png']
	},
	{
		id: 'english',
		title: 'English Grammar',
		description: 'Nouns, plurals, pronouns and articles for younger students · 6 topics',
		group: 'little',
		loadText: async () => (await import('./english_v1.txt?raw')).default,
		images: []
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
