import { App, MarkdownView, TFile } from 'obsidian';
import MiniSearch from 'minisearch';
import * as snowball from 'snowball-stemmers';
import { ChatContextMode } from './types';
import { t } from './i18n';
import { clamp, truncateText } from './utils';
import { cosineSimilarity } from './embeddings';
import { extractWikiLinks } from './audit';

export interface RetrievedNote {
	path: string;
	title: string;
	text: string;
	score: number;
}

export interface ChatContextResult {
	context: string;
	/** Пути заметок без .md — для источников и викиссылок. */
	sources: string[];
}

/** Функция получения эмбеддингов для семантического ре-ранжирования. */
export type Embedder = (texts: string[]) => Promise<number[][]>;

export interface SearchOptions {
	embedder?: Embedder;
	semanticWeight?: number;
	/** Ключ модели эмбеддингов для кэша (например, baseUrl|model). */
	embeddingCacheKey?: string;
	/** Ограничение области поиска: true — учитывать заметку по пути (id файла с .md). */
	filter?: (filePath: string) => boolean;
}

const STOP_WORDS = new Set([
	'и', 'в', 'во', 'на', 'по', 'что', 'как', 'это', 'этот', 'эта', 'эти', 'для', 'с', 'со', 'к', 'ко', 'о', 'об', 'от', 'до', 'из', 'у', 'за', 'не', 'но', 'а',
	'же', 'бы', 'или', 'при', 'также', 'его', 'её', 'ее', 'их', 'мы', 'вы', 'они', 'я', 'ты', 'он', 'она', 'оно', 'мне', 'тебя', 'нас', 'вас', 'ему', 'ней',
	'меня', 'него', 'нее', 'них', 'нам', 'вам', 'им', 'этом', 'этого', 'этой', 'эту', 'тот', 'та', 'те', 'все', 'весь', 'вся', 'всё', 'ещё', 'еще', 'уже',
	'только', 'есть', 'был', 'была', 'было', 'были', 'будет', 'будут', 'чтобы', 'если', 'то', 'там', 'тут', 'где', 'когда', 'чем', 'кто', 'какой', 'какая',
	'какое', 'какие', 'которые', 'который', 'которая', 'которое', 'расскажи', 'подскажи', 'найди', 'покажи', 'скажи', 'можешь', 'можно', 'нужно', 'почему',
	'зачем', 'ли', 'вот', 'того', 'тому', 'про', 'над', 'под', 'без', 'свой', 'свои', 'наши', 'ваши', 'тебе', 'пожалуйста', 'кратко', 'коротко',
	'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were', 'what', 'how', 'about', 'can', 'you', 'your', 'not', 'but', 'tell', 'me',
	'please', 'some', 'any', 'have', 'has', 'had', 'does', 'did', 'will', 'would', 'should', 'could', 'there', 'their', 'they', 'them', 'then', 'than',
	'into', 'over', 'under', 'also', 'which', 'who', 'when', 'where', 'why', 'is', 'an', 'of', 'to', 'in', 'on', 'it', 'as', 'at', 'be', 'by', 'or',
]);

const ruStemmer = snowball.newStemmer('russian');
const enStemmer = snowball.newStemmer('english');
const CYRILLIC = /[\u0400-\u04FF]/;

function stem(token: string): string {
	try {
		return CYRILLIC.test(token) ? ruStemmer.stem(token) : enStemmer.stem(token);
	} catch {
		return token;
	}
}

/** Разбивает текст на значимые слова (без стоп-слов). */
export function tokenizeText(text: string): string[] {
	const raw = (text ?? '')
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.map((x) => x.trim())
		.filter((x) => x.length >= 2 && x.length <= 64 && !STOP_WORDS.has(x));
	return raw;
}

/** Нормализация термина для индекса и запроса (Snowball RU/EN + стоп-слова). */
export function processTerm(term: string): string | null {
	const lower = (term ?? '').toLowerCase();
	if (lower.length < 2 || STOP_WORDS.has(lower)) return null;
	return stem(lower);
}

/** Совместимость: список значимых терминов запроса (после стемминга). */
export function tokenizeQuery(query: string): string[] {
	return Array.from(new Set(tokenizeText(query).map((x) => processTerm(x) ?? '').filter(Boolean)));
}

interface CachedDoc {
	mtime: number;
	size: number;
	content: string;
	title: string;
}

function makeExcerpt(content: string, query: string, maxChars: number): string {
	const limit = Math.max(400, maxChars);
	if (content.length <= limit) return content.trim();
	const lower = content.toLowerCase();
	const terms = tokenizeQuery(query);
	let idx = -1;
	for (const term of terms) {
		const i = lower.indexOf(term);
		if (i >= 0 && (idx === -1 || i < idx)) idx = i;
	}
	if (idx < 0) {
		for (const raw of tokenizeText(query)) {
			const i = lower.indexOf(raw);
			if (i >= 0 && (idx === -1 || i < idx)) idx = i;
		}
	}
	if (idx < 0) idx = 0;
	let start = Math.max(0, idx - Math.floor(limit * 0.2));
	let end = Math.min(content.length, start + limit);
	if (start > 0) {
		const prevNl = content.lastIndexOf('\n', start);
		if (prevNl !== -1 && start - prevNl < 160) start = prevNl + 1;
	}
	if (end < content.length) {
		const nextNl = content.indexOf('\n', end);
		if (nextNl !== -1 && nextNl - end < 200) end = nextNl;
	}
	return `${start > 0 ? '…' : ''}${content.slice(start, end).trim()}${end < content.length ? '…' : ''}`;
}

/**
 * Инкрементальный полнотекстовый индекс заметок: MiniSearch + Snowball-стеммеры RU/EN.
 * При каждом запросе синхронизирует только изменённые файлы по mtime/size.
 */
export class VaultIndex {
	private mini: MiniSearch<{ id: string; title: string; content: string }>;
	private docs = new Map<string, CachedDoc>();
	private embeddingCache = new Map<string, number[]>();

	constructor() {
		this.mini = new MiniSearch({
			fields: ['title', 'content'],
			storeFields: [],
			tokenize: tokenizeText,
			processTerm: (term) => processTerm(term),
			searchOptions: {
				prefix: true,
				fuzzy: 0.15,
				boost: { title: 3 },
				combineWith: 'OR',
			},
		});
	}

	async sync(app: App): Promise<void> {
		const files = app.vault.getMarkdownFiles();
		const seen = new Set<string>();
		const changed: TFile[] = [];
		for (const file of files) {
			seen.add(file.path);
			const cached = this.docs.get(file.path);
			if (!cached || cached.mtime !== file.stat.mtime || cached.size !== file.stat.size) {
				changed.push(file);
			}
		}
		if (changed.length > 0) {
			const contents = await Promise.all(
				changed.map(async (file) => {
					try {
						return await app.vault.cachedRead(file);
					} catch {
						return '';
					}
				}),
			);
			for (let i = 0; i < changed.length; i++) {
				const file = changed[i];
				const content = contents[i];
				const title = file.basename;
				const old = this.docs.get(file.path);
				if (old) {
					this.mini.replace({ id: file.path, title, content });
				} else {
					this.mini.add({ id: file.path, title, content });
				}
				this.docs.set(file.path, { mtime: file.stat.mtime, size: file.stat.size, content, title });
			}
		}
		for (const path of Array.from(this.docs.keys())) {
			if (!seen.has(path)) {
				try {
					this.mini.discard(path);
				} catch {
					// ignore
				}
				this.docs.delete(path);
			}
		}
	}

	async search(
		app: App,
		query: string,
		maxNotes = 5,
		excerptChars = 2600,
		options: SearchOptions = {},
	): Promise<RetrievedNote[]> {
		const q = (query ?? '').trim();
		if (!q || tokenizeQuery(q).length === 0) return [];
		await this.sync(app);
		const filter = options.filter;
		const lexical = filter
			? this.mini.search(q, { filter: (result) => filter(String(result.id)) })
			: this.mini.search(q);
		if (lexical.length === 0) return [];
		const limit = options.embedder ? Math.max(maxNotes * 3, 12) : maxNotes;
		const candidates = lexical.slice(0, limit).map((r) => {
			const id = String(r.id);
			const doc = this.docs.get(id);
			const path = id.replace(/\.md$/i, '');
			const title = doc?.title ?? path.split('/').pop() ?? path;
			return {
				id,
				doc,
				path,
				title,
				excerpt: makeExcerpt(doc?.content ?? '', q, excerptChars),
				score: r.score,
			};
		});

		if (options.embedder && candidates.length > 1) {
			try {
				const keyFor = (c: (typeof candidates)[number]): string =>
					`${options.embeddingCacheKey ?? 'default'}:${c.id}:${c.doc?.mtime ?? 0}:${c.doc?.size ?? 0}`;
				const missing = candidates.filter((c) => !this.embeddingCache.has(keyFor(c)));
				const texts = [
					q,
					...missing.map((c) => `${c.title}\n${(c.doc?.content ?? '').slice(0, 1600)}`),
				];
				const vectors = await options.embedder(texts);
				if (!Array.isArray(vectors) || vectors.length !== texts.length) {
					throw new Error('Invalid embeddings result');
				}
				const queryVector = vectors[0];
				missing.forEach((c, i) => this.embeddingCache.set(keyFor(c), vectors[i + 1]));
				const maxLexical = Math.max(...candidates.map((c) => c.score), 1e-9);
				const weight = clamp(options.semanticWeight ?? 0.5, 0, 1);
				for (const c of candidates) {
					const vec = this.embeddingCache.get(keyFor(c));
					const semantic = vec ? Math.max(0, cosineSimilarity(queryVector, vec)) : 0;
					c.score = (1 - weight) * (c.score / maxLexical) + weight * semantic;
				}
				candidates.sort((a, b) => b.score - a.score);
			} catch {
				// Семантический ре-ранкинг опционален: при ошибке остаётся лексический порядок.
			}
		}

		return candidates.slice(0, maxNotes).map((c) => ({
			path: c.path,
			title: c.title,
			text: c.excerpt,
			score: c.score,
		}));
	}

	get indexedCount(): number {
		return this.docs.size;
	}
}

/** Удобная обёртка для тестов/внешних вызовов. */
export async function retrieveNotes(
	app: App,
	query: string,
	maxNotes = 5,
	excerptChars = 2600,
	index: VaultIndex = new VaultIndex(),
): Promise<RetrievedNote[]> {
	return index.search(app, query, maxNotes, excerptChars);
}

export interface RelatedNote {
	path: string;
	title: string;
	content: string;
	/** Уровень ссылки: 1 — прямая ссылка из исходной заметки, 2 — ссылка из ссылки и т. д. */
	depth: number;
}

interface LinkFile {
	path: string;
	basename: string;
}

function normalizeLinkTarget(target: string): string {
	return (target ?? '')
		.trim()
		.replace(/\\/g, '/')
		.replace(/^\.\/+/, '')
		.replace(/^\/+/, '')
		.replace(/\.md$/i, '');
}

/** Разрешает цель [[вики-ссылки]] в путь Markdown-заметки (без учёта регистра). */
export function resolveWikiLinkPath(target: string, files: LinkFile[], sourcePath: string): string | null {
	const clean = normalizeLinkTarget(target);
	if (!clean) return null;
	const lower = clean.toLowerCase();
	const byPath = new Map(files.map((f) => [f.path.toLowerCase().replace(/\.md$/i, ''), f.path]));
	const byBasename = new Map<string, string>();
	for (const f of files) {
		const key = f.basename.toLowerCase();
		if (!byBasename.has(key)) byBasename.set(key, f.path);
	}
	if (lower.includes('/')) {
		if (lower.startsWith('../') || lower.startsWith('./')) {
			const baseDir = sourcePath.includes('/') ? sourcePath.slice(0, sourcePath.lastIndexOf('/')) : '';
			const segments = `${baseDir}/${clean}`.split('/');
			const resolved: string[] = [];
			for (const seg of segments) {
				if (!seg || seg === '.') continue;
				if (seg === '..') resolved.pop();
				else resolved.push(seg);
			}
			const key = resolved.join('/').toLowerCase();
			return byPath.get(key) ?? null;
		}
		const exact = byPath.get(lower);
		if (exact) return exact;
		const suffix = `/${lower}`;
		for (const [key, original] of byPath) {
			if (key.endsWith(suffix)) return original;
		}
		return null;
	}
	// Ссылка по имени: сначала ищем рядом с исходной заметкой, затем по всему хранилищу.
	const sourceDir = sourcePath.includes('/') ? sourcePath.slice(0, sourcePath.lastIndexOf('/')) : '';
	if (sourceDir) {
		const local = byPath.get(`${sourceDir}/${lower}`.toLowerCase());
		if (local) return local;
	}
	return byBasename.get(lower) ?? null;
}

/**
 * Собирает связанные заметки по вики-ссылкам в ширину до глубины depth (0–3).
 * Исходные заметки в результат не входят; читаются только Markdown-файлы хранилища.
 */
export async function collectRelatedNotes(
	app: App,
	startFiles: Array<{ path: string; basename?: string }>,
	depth: number,
	maxNotes = 6,
): Promise<RelatedNote[]> {
	const levels = Math.max(0, Math.min(3, Math.floor(Number.isFinite(depth) ? depth : 0)));
	const limit = Math.max(0, Math.min(20, Math.floor(Number.isFinite(maxNotes) ? maxNotes : 6)));
	if (levels === 0 || limit === 0) return [];
	const fileObjs = new Map<string, TFile>();
	const files: LinkFile[] = [];
	for (const file of app.vault.getMarkdownFiles()) {
		fileObjs.set(file.path, file);
		files.push({ path: file.path, basename: file.basename });
	}
	const contents = new Map<string, string>();
	const readContent = async (path: string): Promise<string> => {
		if (contents.has(path)) return contents.get(path) ?? '';
		const tf = fileObjs.get(path);
		let content = '';
		if (tf) {
			try {
				content = await app.vault.cachedRead(tf);
			} catch {
				content = '';
			}
		}
		contents.set(path, content);
		return content;
	};
	const visited = new Set<string>(startFiles.map((f) => f.path));
	const related: RelatedNote[] = [];
	let frontier = startFiles.map((f) => f.path);
	for (let level = 1; level <= levels && related.length < limit && frontier.length > 0; level++) {
		const next: string[] = [];
		for (const source of frontier) {
			const content = await readContent(source);
			for (const link of extractWikiLinks(content)) {
				const target = resolveWikiLinkPath(link, files, source);
				if (!target || visited.has(target)) continue;
				visited.add(target);
				const tf = fileObjs.get(target);
				const title = tf?.basename ?? target.split('/').pop() ?? target;
				related.push({ path: target, title, content: await readContent(target), depth: level });
				next.push(target);
				if (related.length >= limit) break;
			}
			if (related.length >= limit) break;
		}
		frontier = next;
	}
	return related;
}

export interface ChatContextOptions extends SearchOptions {
	index?: VaultIndex;
	/** Максимум символов контекста, отправляемых в модель. */
	maxContextChars?: number;
	/** Глубина обхода связанных заметок по вики-ссылкам (0 — не добавлять связанные). */
	relatedDepth?: number;
	/** Максимум связанных заметок, добавляемых в контекст. */
	relatedMaxNotes?: number;
}

function relatedBlock(note: RelatedNote, maxChars: number): string {
	return `${t('retrieval.relatedNoteHeader', { name: note.title, path: note.path, depth: note.depth })}\n\n${truncateText(note.content.trim() || '—', maxChars)}`;
}

/** Готовит контекст для чата в зависимости от выбранного режима. */
export async function buildChatContext(
	app: App,
	mode: ChatContextMode,
	query: string,
	fallbackView: MarkdownView | null = null,
	options: ChatContextOptions = {},
): Promise<ChatContextResult> {
	const maxChars = Math.max(1000, options.maxContextChars ?? 16000);
	if (mode === 'none') return { context: '', sources: [] };

	if (mode === 'current') {
		const file = fallbackView?.file ?? app.workspace.getActiveFile();
		if (!file || file.extension !== 'md') return { context: '', sources: [] };
		const content = await app.vault.cachedRead(file);
		const header = t('retrieval.currentNote', { name: file.basename, path: file.path });
		const blocks = [`${header}\n\n${content.trim() || '—'}`];
		const relatedDepth = options.relatedDepth ?? 0;
		const related =
			relatedDepth > 0
				? await collectRelatedNotes(
						app,
						[{ path: file.path, basename: file.basename }],
						relatedDepth,
						options.relatedMaxNotes ?? 6,
					)
				: [];
		const perRelated = Math.max(400, Math.floor(maxChars / Math.max(1, related.length + 1)));
		for (const note of related) blocks.push(relatedBlock(note, perRelated));
		return {
			context: truncateText(blocks.join('\n\n---\n\n'), maxChars),
			sources: [file.path.replace(/\.md$/i, ''), ...related.map((n) => n.path.replace(/\.md$/i, ''))],
		};
	}

	if (mode === 'selection') {
		const view = app.workspace.getActiveViewOfType(MarkdownView) ?? fallbackView;
		const file = view?.file ?? app.workspace.getActiveFile();
		const selection = view?.editor.getSelection()?.trim() ?? '';
		if (!selection) return { context: '', sources: [] };
		const header = file
			? t('retrieval.selectionFrom', { name: file.basename })
			: t('retrieval.selectionOnly');
		return {
			context: `${header}\n\n${truncateText(selection, maxChars)}`,
			sources: file ? [file.path.replace(/\.md$/i, '')] : [],
		};
	}

	// mode === 'vault'
	const index = options.index ?? new VaultIndex();
	const maxNotes = 5;
	const perNote = Math.min(2600, Math.max(500, Math.floor(maxChars / maxNotes)));
	const notes = await index.search(app, query, maxNotes, perNote, {
		embedder: options.embedder,
		semanticWeight: options.semanticWeight,
		embeddingCacheKey: options.embeddingCacheKey,
		filter: options.filter,
	});
	if (notes.length === 0) return { context: t('retrieval.nothingFound'), sources: [] };
	const blocks = notes.map(
		(n) => `${t('retrieval.noteHeader', { name: n.title, path: n.path })}\n\n${n.text}`,
	);
	const relatedDepth = options.relatedDepth ?? 0;
	const related =
		relatedDepth > 0
			? await collectRelatedNotes(
					app,
					notes.map((n) => ({ path: `${n.path}.md` })),
					relatedDepth,
					options.relatedMaxNotes ?? 6,
				)
			: [];
	if (related.length > 0) {
		const perRelated = Math.max(400, Math.floor(maxChars / Math.max(1, notes.length + related.length)));
		for (const note of related) blocks.push(relatedBlock(note, perRelated));
	}
	const context = truncateText(blocks.join('\n\n---\n\n'), maxChars);
	return { context, sources: [...notes.map((n) => n.path), ...related.map((n) => n.path.replace(/\.md$/i, ''))] };
}
