import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownView } from 'obsidian';
import { VaultIndex, buildChatContext, collectRelatedNotes, processTerm, resolveWikiLinkPath, tokenizeQuery } from '../src/retrieval';
import { setLocale } from '../src/i18n';

afterEach(() => setLocale('en'));

interface MockFile {
	path: string;
	basename: string;
	extension: string;
	stat: { mtime: number; size: number; ctime: number };
	parent: { path: string };
	content: string;
}

function makeMockFile(path: string, content: string, mtime = 1): MockFile {
	const name = path.split('/').pop() ?? path;
	const dot = name.lastIndexOf('.');
	const parts = path.split('/');
	parts.pop();
	return {
		path,
		basename: dot > 0 ? name.slice(0, dot) : name,
		extension: dot > 0 ? name.slice(dot + 1) : '',
		stat: { mtime, size: content.length, ctime: mtime },
		parent: { path: parts.length ? parts.join('/') : '/' },
		content,
	};
}

function makeApp(initial: Record<string, { content: string; mtime?: number }>) {
	const files = new Map<string, MockFile>();
	for (const [path, item] of Object.entries(initial)) {
		files.set(path, makeMockFile(path, item.content, item.mtime ?? 1));
	}
	const state = {
		activeFile: null as MockFile | null,
		selection: '',
	};
	const app = {
		vault: {
			getMarkdownFiles: () => Array.from(files.values()),
			cachedRead: async (file: MockFile) => file.content,
		},
		workspace: {
			getActiveFile: () => state.activeFile,
			getActiveViewOfType: (cls: unknown) => {
				if (cls !== MarkdownView || !state.activeFile) return null;
				return {
					file: state.activeFile,
					editor: {
						selection: state.selection,
						getSelection: () => state.selection,
					},
				};
			},
		},
	};
	return { app: app as never, files, state };
}

describe('stemming and query tokenization', () => {
	it('stems Russian and English words with Snowball', () => {
		expect(processTerm('вампиров')).toBe(processTerm('вампиры'));
		expect(processTerm('вампиров')).toBe('вампир');
		expect(processTerm('running')).toBe('run');
		expect(processTerm('the')).toBeNull();
	});

	it('drops stop words and deduplicates query terms', () => {
		const terms = tokenizeQuery('Расскажи про вампиров и их природу, вампиров');
		expect(terms).toContain('вампир');
		expect(terms).toContain('природ');
		expect(terms).not.toContain('расскажи');
		expect(terms.filter((x) => x === 'вампир').length).toBe(1);
	});
});

describe('VaultIndex', () => {
	it('finds relevant notes and returns excerpts', async () => {
		const { app } = makeApp({
			'lore/vampires.md': { content: 'Вампиры обладают Ядром и рангами. Кровь и тьма ведут их по пути силы.' },
			'cooking/soup.md': { content: 'Рецепт супа: картофель, морковь и немного соли.' },
			'work/tasks.md': { content: 'Задачи на неделю: проверить склад, заказать упаковку.' },
		});
		const index = new VaultIndex();
		const lore = await index.search(app, 'Как устроены вампиры?');
		expect(lore.length).toBeGreaterThan(0);
		expect(lore[0].path).toBe('lore/vampires');
		expect(lore[0].text).toContain('Вампиры');
		expect(index.indexedCount).toBe(3);

		const cooking = await index.search(app, 'рецепт супа');
		expect(cooking[0].path).toBe('cooking/soup');
	});

	it('updates changed files and removes deleted ones incrementally', async () => {
		const { app, files } = makeApp({
			'notes/a.md': { content: 'Первая версия про вампиров.', mtime: 1 },
			'notes/b.md': { content: 'Заметка про готовку.', mtime: 1 },
		});
		const index = new VaultIndex();
		const first = await index.search(app, 'вампиры');
		expect(first[0].path).toBe('notes/a');

		files.get('notes/a.md')!.content = 'Обновлённый текст про драконов.';
		files.get('notes/a.md')!.stat = { mtime: 2, size: 40, ctime: 2 };
		const dragons = await index.search(app, 'драконы');
		expect(dragons[0].path).toBe('notes/a');

		files.delete('notes/b.md');
		await index.search(app, 'готовка');
		expect(index.indexedCount).toBe(1);
	});

	it('rescores lexical candidates with an optional embedder and falls back on errors', async () => {
		const { app } = makeApp({
			'a.md': { content: 'Проект альфа: бюджет и сроки.' },
			'b.md': { content: 'Проект бета: сроки и поставки.' },
			'c.md': { content: 'Совсем другая заметка про кулинарию.' },
		});
		const index = new VaultIndex();
		const embedder = async (texts: string[]): Promise<number[][]> =>
			texts.map((text) => {
				if (text.includes('бета')) return [1, 0];
				if (text.includes('альфа')) return [0, 1];
				return [1, 0];
			});
		const semantic = await index.search(app, 'проект', 2, 2600, {
			embedder,
			semanticWeight: 1,
			embeddingCacheKey: 'test-model',
		});
		expect(semantic.length).toBeGreaterThan(0);
		expect(semantic[0].path).toBe('b');

		const lexical = await index.search(app, 'проект', 2);
		expect(lexical.length).toBeGreaterThan(0);

		const failing = async (): Promise<number[][]> => {
			throw new Error('embeddings unavailable');
		};
		const fallback = await index.search(app, 'проект', 2, 2600, { embedder: failing });
		expect(fallback.map((r) => r.path).sort()).toEqual(lexical.map((r) => r.path).sort());
	});

	it('returns empty for a query with only stop words', async () => {
		const { app } = makeApp({ 'a.md': { content: 'text' } });
		const index = new VaultIndex();
		expect(await index.search(app, 'что и как')).toEqual([]);
	});

	it('applies a path filter before ranking and building context', async () => {
		const { app } = makeApp({
			'sop/receiving.md': { content: 'Приёмка товара: проверить накладную и упаковку.' },
			'notes/other.md': { content: 'Приёмка товара описана в другом месте.' },
		});
		const index = new VaultIndex();
		const filtered = await index.search(app, 'приёмка товара', 5, 2600, {
			filter: (path) => path === 'sop/receiving.md',
		});
		expect(filtered.map((n) => n.path)).toEqual(['sop/receiving']);
		const ctx = await buildChatContext(app, 'vault', 'приёмка товара', null, {
			index,
			maxContextChars: 4000,
			filter: (path) => path === 'notes/other.md',
		});
		expect(ctx.sources).toEqual(['notes/other']);
		const empty = await buildChatContext(app, 'vault', 'приёмка товара', null, {
			index,
			filter: () => false,
		});
		expect(empty.sources).toEqual([]);
		expect(empty.context).toContain('No matching notes');
	});
});

describe('related notes depth', () => {
	it('resolves wiki link targets by basename, path suffix and relative path', () => {
		const files = [
			{ path: 'Notes/Project.md', basename: 'Project' },
			{ path: 'SOP/Приёмка.md', basename: 'Приёмка' },
			{ path: 'Notes/Sub/Child.md', basename: 'Child' },
		];
		expect(resolveWikiLinkPath('Project', files, 'Other.md')).toBe('Notes/Project.md');
		expect(resolveWikiLinkPath('SOP/Приёмка', files, 'Other.md')).toBe('SOP/Приёмка.md');
		expect(resolveWikiLinkPath('Sub/Child', files, 'Notes/Project.md')).toBe('Notes/Sub/Child.md');
		expect(resolveWikiLinkPath('./Sub/Child', files, 'Notes/Project.md')).toBe('Notes/Sub/Child.md');
		expect(resolveWikiLinkPath('../SOP/Приёмка', files, 'Notes/Project.md')).toBe('SOP/Приёмка.md');
		expect(resolveWikiLinkPath('Missing', files, 'Other.md')).toBeNull();
		expect(resolveWikiLinkPath('logo.png', files, 'Other.md')).toBeNull();
	});

	it('collects linked notes breadth-first up to depth and limit', async () => {
		const { app } = makeApp({
			'A.md': { content: 'Start [[B]] and [[C]] and [[Missing]]' },
			'B.md': { content: 'B links [[D]]' },
			'C.md': { content: 'C no links' },
			'D.md': { content: 'D links [[E]]' },
			'E.md': { content: 'E end' },
		});
		const depth1 = await collectRelatedNotes(app, [{ path: 'A.md' }], 1, 10);
		expect(depth1.map((n) => `${n.path}:${n.depth}`)).toEqual(['B.md:1', 'C.md:1']);
		const depth2 = await collectRelatedNotes(app, [{ path: 'A.md' }], 2, 10);
		expect(depth2.map((n) => `${n.path}:${n.depth}`)).toEqual(['B.md:1', 'C.md:1', 'D.md:2']);
		const limited = await collectRelatedNotes(app, [{ path: 'A.md' }], 2, 2);
		expect(limited).toHaveLength(2);
		expect(await collectRelatedNotes(app, [{ path: 'A.md' }], 0)).toEqual([]);
		expect(await collectRelatedNotes(app, [{ path: 'A.md' }], 1, 0)).toEqual([]);
	});

	it('adds related notes to current note context according to depth and budget', async () => {
		const { app, state, files } = makeApp({
			'note.md': { content: 'Основная заметка со ссылкой [[Detail]].' },
			'Detail.md': { content: 'Связанная деталь: Ядро и ранги.' },
		});
		state.activeFile = files.get('note.md') ?? null;
		const off = await buildChatContext(app, 'current', 'q', null, { relatedDepth: 0 });
		expect(off.sources).toEqual(['note']);
		expect(off.context).not.toContain('Related note');

		const on = await buildChatContext(app, 'current', 'q', null, {
			relatedDepth: 1,
			relatedMaxNotes: 6,
			maxContextChars: 4000,
		});
		expect(on.sources).toEqual(['note', 'Detail']);
		expect(on.context).toContain('Related note "Detail" (Detail.md, depth 1)');
		expect(on.context).toContain('Связанная деталь');
		expect(on.context.length).toBeLessThanOrEqual(4000 + 60);

		const limited = await buildChatContext(app, 'current', 'q', null, {
			relatedDepth: 1,
			relatedMaxNotes: 0,
		});
		expect(limited.sources).toEqual(['note']);
	});

	it('adds linked notes of vault search results when relatedDepth > 0', async () => {
		const { app } = makeApp({
			'start.md': { content: 'Заметка про вампиров со ссылкой [[Detail]].' },
			'Detail.md': { content: 'Детали: Ядро и кровь.' },
		});
		const index = new VaultIndex();
		const off = await buildChatContext(app, 'vault', 'вампиры', null, { index, relatedDepth: 0 });
		expect(off.sources).toEqual(['start']);
		const on = await buildChatContext(app, 'vault', 'вампиры', null, {
			index,
			relatedDepth: 1,
			maxContextChars: 4000,
		});
		expect(on.sources).toContain('start');
		expect(on.sources).toContain('Detail');
		expect(on.context).toContain('Related note "Detail" (Detail.md, depth 1)');
		expect(on.context).toContain('Ядро и кровь');
	});
});

describe('buildChatContext', () => {
	it('builds current note and selection context with path sources', async () => {
		const { app, state } = makeApp({
			'folder/note.md': { content: 'Текущая заметка про вампиров.' },
		});
		const files = (app as { vault: { getMarkdownFiles: () => MockFile[] } }).vault.getMarkdownFiles();
		state.activeFile = files[0];
		setLocale('en');

		const current = await buildChatContext(app, 'current', 'q', null);
		expect(current.sources).toEqual(['folder/note']);
		expect(current.context).toContain('Current note "note"');
		expect(current.context).toContain('Текущая заметка');

		state.selection = 'Выделенная фраза про Ядро';
		const selection = await buildChatContext(app, 'selection', 'q', null);
		expect(selection.sources).toEqual(['folder/note']);
		expect(selection.context).toContain('Selected fragment from "note"');
		expect(selection.context).toContain('Выделенная фраза');
	});

	it('builds vault context through the shared index and reports paths', async () => {
		const { app } = makeApp({
			'lore/vampires.md': { content: 'Вампиры обладают Ядром и рангами.' },
			'cooking/soup.md': { content: 'Рецепт супа: картофель.' },
		});
		const index = new VaultIndex();
		const ctx = await buildChatContext(app, 'vault', 'расскажи про вампиров', null, { index, maxContextChars: 4000 });
		expect(ctx.sources).toEqual(['lore/vampires']);
		expect(ctx.context).toContain('Note "vampires" (lore/vampires)');
		expect(ctx.context.length).toBeLessThanOrEqual(4000 + 40);

		const missing = await buildChatContext(app, 'vault', 'квантовая механика', null, { index });
		expect(missing.sources).toEqual([]);
		expect(missing.context).toContain('No matching notes');
	});
});
