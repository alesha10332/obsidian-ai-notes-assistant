import { App, MarkdownView, TFile } from 'obsidian';
import MiniSearch from 'minisearch';
import * as snowball from 'snowball-stemmers';
import { ChatContextMode } from './types';
import { t } from './i18n';
import { truncateText } from './utils';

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

	async search(app: App, query: string, maxNotes = 5, excerptChars = 2600): Promise<RetrievedNote[]> {
		const q = (query ?? '').trim();
		if (!q || tokenizeQuery(q).length === 0) return [];
		await this.sync(app);
		const results = this.mini.search(q);
		return results.slice(0, maxNotes).map((r) => {
			const id = String(r.id);
			const doc = this.docs.get(id);
			const path = id.replace(/\.md$/i, '');
			const title = doc?.title ?? path.split('/').pop() ?? path;
			return {
				path,
				title,
				text: makeExcerpt(doc?.content ?? '', q, excerptChars),
				score: r.score,
			};
		});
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

export interface ChatContextOptions {
	index?: VaultIndex;
	/** Максимум символов контекста, отправляемых в модель. */
	maxContextChars?: number;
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
		return {
			context: `${t('retrieval.currentNote', { name: file.basename, path: file.path })}\n\n${truncateText(content, maxChars)}`,
			sources: [file.path.replace(/\.md$/i, '')],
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
	const notes = await index.search(app, query, maxNotes, perNote);
	if (notes.length === 0) return { context: t('retrieval.nothingFound'), sources: [] };
	const blocks = notes.map(
		(n) => `${t('retrieval.noteHeader', { name: n.title, path: n.path })}\n\n${n.text}`,
	);
	const context = truncateText(blocks.join('\n\n---\n\n'), maxChars);
	return { context, sources: notes.map((n) => n.path) };
}
