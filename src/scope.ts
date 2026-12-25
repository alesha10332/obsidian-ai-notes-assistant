import { App, TFile } from 'obsidian';

export type ScopeKind = 'all' | 'folder' | 'tag' | 'note';

export interface ParsedScope {
	kind: ScopeKind;
	value: string;
}

export interface ResolvedScope {
	kind: ScopeKind;
	value: string;
	label: string;
	/** true — ни одна заметка не подходит под область. */
	empty: boolean;
	matched: number;
	filter?: (filePath: string) => boolean;
}

interface FileCacheLike {
	tags?: Array<{ tag?: unknown }>;
	frontmatter?: { tags?: unknown } | null;
}

interface MetadataCacheLike {
	getFileCache?: (file: TFile) => FileCacheLike | null;
}

/**
 * Синтаксис области поиска:
 *   (пусто)     — всё хранилище
 *   папка/      — только заметки внутри папки (рекурсивно)
 *   #тег        — только заметки с тегом (inline или frontmatter)
 *   @Заметка    — только указанная заметка (по имени или пути; можно [[Заметка]])
 */
export function parseScopeQuery(raw: string): ParsedScope {
	const text = (raw ?? '').trim();
	if (!text) return { kind: 'all', value: '' };
	if (text.startsWith('#')) {
		const tag = text.replace(/^#+/, '').trim().toLowerCase();
		return tag ? { kind: 'tag', value: tag } : { kind: 'all', value: '' };
	}
	if (text.startsWith('@')) {
		const note = text
			.slice(1)
			.trim()
			.replace(/^\[\[/, '')
			.replace(/\]\]$/, '')
			.replace(/\.md$/i, '')
			.trim();
		return note ? { kind: 'note', value: note } : { kind: 'all', value: '' };
	}
	if (text.startsWith('[[') && text.endsWith(']]')) {
		const note = text.slice(2, -2).replace(/\.md$/i, '').trim();
		return note ? { kind: 'note', value: note } : { kind: 'all', value: '' };
	}
	const folder = text.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
	return folder ? { kind: 'folder', value: folder } : { kind: 'all', value: '' };
}

function normalizeTag(raw: string): string {
	return raw.trim().replace(/^#+/, '').toLowerCase();
}

/** Inline-теги #tag (вне заголовков — после # не должно быть пробела). */
export function extractInlineTags(content: string): string[] {
	const out: string[] = [];
	const re = /(?:^|[\s(])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu;
	let match: RegExpExecArray | null;
	while ((match = re.exec(content ?? '')) !== null) out.push(normalizeTag(match[1]));
	return Array.from(new Set(out));
}

/** Простой разбор frontmatter.tags (строка или массив) — запасной путь без metadataCache. */
export function extractFrontmatterTags(content: string): string[] {
	const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content ?? '');
	if (!match) return [];
	const out: string[] = [];
	for (const line of match[1].split(/\r?\n/)) {
		const m = /^tags:\s*(.*)$/i.exec(line.trim());
		if (!m) continue;
		const value = m[1].trim().replace(/^\[|\]$/g, '');
		for (const part of value.split(',')) {
			const tag = normalizeTag(part.replace(/^['"]|['"]$/g, ''));
			if (tag) out.push(tag);
		}
	}
	return Array.from(new Set(out));
}

function tagMatches(tag: string, target: string): boolean {
	return tag === target || tag.startsWith(`${target}/`);
}

/** Фильтр по области поиска для чата (папка/тег/заметка). */
export async function resolveChatScope(app: App, raw: string): Promise<ResolvedScope> {
	const parsed = parseScopeQuery(raw);
	const files = app.vault.getMarkdownFiles();
	if (parsed.kind === 'all') {
		return { kind: 'all', value: '', label: '', empty: false, matched: files.length };
	}
	if (parsed.kind === 'folder') {
		const folder = parsed.value.toLowerCase();
		const filter = (filePath: string): boolean => {
			const p = (filePath ?? '').replace(/\\/g, '/').toLowerCase();
			return p === folder || p.startsWith(`${folder}/`);
		};
		const matched = files.filter((f) => filter(f.path)).length;
		return { kind: 'folder', value: parsed.value, label: `${parsed.value}/`, empty: matched === 0, matched, filter };
	}
	if (parsed.kind === 'note') {
		const target = parsed.value.toLowerCase();
		const targetNoExt = target.replace(/\.md$/i, '');
		const matches = files.filter((f) => {
			const path = f.path.replace(/\\/g, '/').toLowerCase();
			const pathNoExt = path.replace(/\.md$/i, '');
			const base = f.basename.toLowerCase();
			return pathNoExt === targetNoExt || base === targetNoExt || pathNoExt.endsWith(`/${targetNoExt}`);
		});
		const paths = new Set(matches.map((f) => f.path));
		return {
			kind: 'note',
			value: parsed.value,
			label: `@${parsed.value}`,
			empty: matches.length === 0,
			matched: matches.length,
			filter: (filePath: string) => paths.has(filePath),
		};
	}

	// tag
	const target = parsed.value;
	const cacheApi = (app as unknown as { metadataCache?: MetadataCacheLike }).metadataCache;
	const useCache = typeof cacheApi?.getFileCache === 'function';
	const paths = new Set<string>();
	for (const file of files) {
		let tags: string[] = [];
		if (useCache) {
			const cache = cacheApi.getFileCache?.(file) ?? null;
			if (cache) {
				for (const item of cache.tags ?? []) {
					if (typeof item?.tag === 'string') tags.push(normalizeTag(item.tag));
				}
				const fm = cache.frontmatter?.tags;
				if (Array.isArray(fm)) {
					for (const item of fm) if (typeof item === 'string') tags.push(normalizeTag(item));
				} else if (typeof fm === 'string') {
					for (const part of fm.split(/[,\s]+/)) tags.push(normalizeTag(part));
				}
			}
		} else {
			try {
				const content = await app.vault.cachedRead(file);
				tags = [...extractInlineTags(content), ...extractFrontmatterTags(content)];
			} catch {
				tags = [];
			}
		}
		if (tags.some((tag) => tag && tagMatches(tag, target))) paths.add(file.path);
	}
	return {
		kind: 'tag',
		value: parsed.value,
		label: `#${parsed.value}`,
		empty: paths.size === 0,
		matched: paths.size,
		filter: (filePath: string) => paths.has(filePath),
	};
}
