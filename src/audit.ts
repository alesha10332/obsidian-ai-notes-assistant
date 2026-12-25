import { ApiMessage } from './ai';
import { t } from './i18n';
import { truncateText } from './utils';

export interface AuditFile {
	path: string;
	basename?: string;
}

function stripCode(content: string): string {
	return content.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
}

/** Извлекает цели вики-ссылок [[target|alias]], [[target#heading]] (без кода и пустых целей). */
export function extractWikiLinks(content: string): string[] {
	const text = stripCode(content ?? '');
	const links: string[] = [];
	const re = /!?\[\[([^\]\n]+)\]\]/g;
	let match: RegExpExecArray | null;
	while ((match = re.exec(text)) !== null) {
		const raw = match[1];
		const target = raw.split('|')[0].split('#')[0].trim();
		if (!target) continue;
		if (/^(?:https?:|mailto:|obsidian:)/i.test(target)) continue;
		links.push(target.replace(/\\/g, '/'));
	}
	return links;
}

function lowerNoExt(path: string): string {
	return path.replace(/\\/g, '/').replace(/\.md$/i, '').toLowerCase();
}

/** Возвращает уникальные битые вики-ссылки (по путям и именам файлов хранилища). */
export function findBrokenWikiLinks(content: string, existingFiles: AuditFile[]): string[] {
	const paths = new Set<string>();
	const names = new Set<string>();
	for (const file of existingFiles) {
		const path = (file.path ?? '').replace(/\\/g, '/');
		if (!path) continue;
		paths.add(path.toLowerCase());
		paths.add(lowerNoExt(path));
		const name = (file.basename ?? path.split('/').pop() ?? path).replace(/\.md$/i, '');
		names.add(name.toLowerCase());
		names.add(path.split('/').pop()?.toLowerCase() ?? name.toLowerCase());
	}
	const seen = new Set<string>();
	const broken: string[] = [];
	for (const target of extractWikiLinks(content)) {
		const cleaned = target.replace(/^\.\/+/, '').replace(/^\/+/, '');
		const key = cleaned.toLowerCase();
		const isPath = cleaned.includes('/');
		const candidates = [key, lowerNoExt(cleaned)];
		const found = isPath ? candidates.some((c) => paths.has(c)) : candidates.some((c) => names.has(c) || names.has(`${c}.md`));
		if (!found && !seen.has(target.toLowerCase())) {
			seen.add(target.toLowerCase());
			broken.push(target);
		}
	}
	return broken;
}

export function buildAuditMessages(params: {
	notePath: string;
	title: string;
	content: string;
	existingFiles: AuditFile[];
	extraInstruction?: string;
	maxChars?: number;
}): ApiMessage[] {
	const maxChars = Math.max(2000, params.maxChars ?? 30000);
	const broken = findBrokenWikiLinks(params.content, params.existingFiles);
	const parts = [t('prompt.audit.note', { name: params.title, path: params.notePath })];
	const extra = (params.extraInstruction ?? '').trim();
	if (extra) parts.push(t('prompt.audit.extra', { extra }));
	parts.push(
		broken.length > 0
			? t('prompt.audit.linksBroken', { links: broken.map((x) => `[[${x}]]`).join(', ') })
			: t('prompt.audit.linksOk'),
	);
	const body = (params.content ?? '').trim() || '—';
	parts.push(`${t('prompt.audit.content')}\n"""\n${truncateText(body, maxChars)}\n"""`);
	return [
		{ role: 'system', content: t('prompt.audit.system') },
		{ role: 'user', content: parts.join('\n\n') },
	];
}
