import { ApiMessage } from './ai';
import { t } from './i18n';
import { sanitizeNoteParts } from './utils';

export interface RouteCandidate {
	/** Путь заметки без .md. */
	path: string;
	title: string;
	excerpt: string;
}

export interface RouteItem {
	action: 'append' | 'create';
	/** Путь без .md (для append — канонический путь из existingPaths). */
	path: string;
	content: string;
	reason: string;
}

export function buildRouteMessages(source: string, candidates: RouteCandidate[]): ApiMessage[] {
	const candBlock =
		candidates.length > 0
			? candidates
					.map((c) => `- path: ${c.path}\n  title: ${c.title}\n  excerpt: ${c.excerpt.replace(/\s+/g, ' ').slice(0, 400)}`)
					.join('\n')
			: t('prompt.route.noCandidates');
	const user = [
		t('prompt.route.source'),
		'"""',
		source.trim(),
		'"""',
		'',
		t('prompt.route.candidates'),
		candBlock,
	].join('\n');
	return [
		{ role: 'system', content: t('prompt.route.system') },
		{ role: 'user', content: user },
	];
}

function extractJson(raw: string): string {
	let text = (raw ?? '').trim();
	text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
	const start = text.indexOf('{');
	const end = text.lastIndexOf('}');
	if (start >= 0 && end > start) return text.slice(start, end + 1);
	return text;
}

/**
 * Разбирает JSON-план маршрутизации от ИИ. append разрешён только для existingPaths,
 * create — с безопасным именем; дубликаты и пустой контент отбрасываются. Бросает при невалидном JSON.
 */
export function parseRoutePlan(raw: string, existingPaths: string[]): RouteItem[] {
	let parsed: unknown;
	try {
		parsed = JSON.parse(extractJson(raw));
	} catch {
		throw new Error(t('route.error.invalid'));
	}
	if (!parsed || typeof parsed !== 'object') throw new Error(t('route.error.invalid'));
	const list = Array.isArray(parsed)
		? parsed
		: Array.isArray((parsed as { items?: unknown }).items)
			? ((parsed as { items: unknown[] }).items)
			: null;
	if (!list) throw new Error(t('route.error.invalid'));

	const existingMap = new Map<string, string>();
	for (const p of existingPaths) {
		const clean = (p ?? '').replace(/\\/g, '/').replace(/\.md$/i, '').replace(/^\/+|\/+$/g, '');
		if (!clean) continue;
		existingMap.set(clean.toLowerCase(), clean);
	}

	const out: RouteItem[] = [];
	const seen = new Set<string>();
	for (const entry of list) {
		if (!entry || typeof entry !== 'object') continue;
		const obj = entry as Record<string, unknown>;
		const action = obj.action === 'create' ? 'create' : obj.action === 'append' ? 'append' : null;
		if (!action) continue;
		const rawPath =
			typeof obj.path === 'string' ? obj.path.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : '';
		const content = typeof obj.content === 'string' ? obj.content.trim() : '';
		if (!rawPath || !content) continue;
		const reason = typeof obj.reason === 'string' ? obj.reason.trim() : '';

		let finalAction: 'append' | 'create' = action;
		let finalPath = '';
		if (action === 'append') {
			const canonical = existingMap.get(rawPath.replace(/\.md$/i, '').toLowerCase());
			if (!canonical) continue;
			finalPath = canonical;
		} else {
			let parts: string[];
			try {
				parts = sanitizeNoteParts(rawPath);
			} catch {
				continue;
			}
			if (parts.length === 0) continue;
			finalPath = parts.join('/');
			const existing = existingMap.get(finalPath.toLowerCase());
			if (existing) {
				finalAction = 'append';
				finalPath = existing;
			}
		}
		const key = `${finalAction}:${finalPath.toLowerCase()}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push({ action: finalAction, path: finalPath, content, reason });
		if (out.length >= 5) break;
	}
	return out;
}
