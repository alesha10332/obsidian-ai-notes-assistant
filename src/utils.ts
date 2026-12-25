import { AiNotesSettings, FormatId, getFormat } from './types';
import { t } from './i18n';

function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

export function formatDate(date: Date = new Date()): string {
	return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function formatNow(date: Date = new Date()): string {
	return `${formatDate(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function errText(e: unknown): string {
	if (e instanceof Error) return e.message;
	return String(e);
}

export function clamp(value: number, min: number, max: number): number {
	if (!Number.isFinite(value)) return min;
	return Math.min(max, Math.max(min, value));
}

/** Собирает блок для вставки в заметку: заголовок с датой (если включён) + содержимое. */
export function buildInsertBlock(
	content: string,
	formatId: FormatId,
	settings: Pick<AiNotesSettings, 'addHeading' | 'headingTemplate'>,
	date: Date = new Date(),
): string {
	const body = content.trim();
	if (!settings.addHeading) return body;
	const fmt = getFormat(formatId);
	const dateStr = formatNow(date);
	const template = settings.headingTemplate.trim() || t('default.heading');
	const heading = template.split('{format}').join(fmt.headingLabel).split('{date}').join(dateStr).trim();
	return heading ? `${heading}\n\n${body}` : body;
}

/** Дописывает блок в конец существующего текста заметки, не ломая пустые строки. */
export function appendToNote(existing: string, block: string): string {
	const left = existing.replace(/\s+$/, '');
	const right = block.replace(/^\s+/, '').replace(/\s+$/, '');
	if (!left) return `${right}\n`;
	if (!right) return `${left}\n`;
	return `${left}\n\n${right}\n`;
}

/** Обрезает слишком длинный текст, оставляя пометку. */
export function truncateText(text: string, maxChars: number): string {
	if (maxChars <= 0) return '';
	if (text.length <= maxChars) return text;
	return `${text.slice(0, maxChars)}\n\n[…text truncated…]`;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/**
 * Нормализует пользовательское имя заметки (можно с папками через «/»).
 * Возвращает безопасные сегменты пути без .md. Бросает Error с локализованным текстом.
 */
export function sanitizeNoteParts(rawName: string): string[] {
	let name = (rawName ?? '').trim().replace(/\.md$/i, '');
	name = name.replace(/[\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
	const rawParts = name.split('/').map((p) => p.trim());
	if (rawParts.some((p) => p === '.' || p === '..')) throw new Error(t('note.error.dot'));
	const parts = rawParts
		.map((p) => p.replace(/[. ]+$/g, ''))
		.filter((p) => p.length > 0);
	if (parts.length === 0) throw new Error(t('note.error.empty'));
	if (parts.some((p) => p.startsWith('.'))) {
		throw new Error(t('note.error.dot'));
	}
	return parts.map((p) => (WINDOWS_RESERVED.test(p) ? `${p}_` : p));
}

/** Ссылка-викиссылка на заметку по пути: [[path|name]] или [[name]]. */
export function wikiLinkForPath(path: string): string {
	const clean = path.replace(/\.md$/i, '');
	const name = clean.split('/').pop() ?? clean;
	return clean.includes('/') ? `[[${clean}|${name}]]` : `[[${name}]]`;
}
