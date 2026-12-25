import { ApiMessage } from './ai';
import { t } from './i18n';
import { formatDate, truncateText } from './utils';

export type ReviewPreset = 'thisWeek' | 'lastWeek' | 'last7' | 'last30' | 'thisMonth';

export const REVIEW_PRESETS: ReviewPreset[] = ['thisWeek', 'lastWeek', 'last7', 'last30', 'thisMonth'];

export interface PeriodRange {
	start: Date;
	end: Date;
}

export interface ReviewFile {
	path: string;
	basename: string;
	mtime?: number;
}

export interface CollectedReviewNote {
	path: string;
	basename: string;
	date: Date;
}

function startOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function addDays(d: Date, delta: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

/** Локальный диапазон дат для пресета периода (неделя начинается с понедельника). */
export function resolvePeriod(preset: ReviewPreset, now: Date = new Date()): PeriodRange {
	const today = startOfDay(now);
	const day = today.getDay(); // 0 = воскресенье, 1 = понедельник
	const mondayOffset = (day + 6) % 7;
	if (preset === 'thisWeek') {
		const start = addDays(today, -mondayOffset);
		return { start, end: endOfDay(addDays(start, 6)) };
	}
	if (preset === 'lastWeek') {
		const start = addDays(today, -mondayOffset - 7);
		return { start, end: endOfDay(addDays(start, 6)) };
	}
	if (preset === 'thisMonth') {
		const start = new Date(today.getFullYear(), today.getMonth(), 1, 0, 0, 0, 0);
		const end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);
		return { start, end };
	}
	if (preset === 'last30') {
		return { start: addDays(today, -29), end: endOfDay(today) };
	}
	return { start: addDays(today, -6), end: endOfDay(today) };
}

/** Дата из имени заметки: YYYY-MM-DD или DD.MM.YYYY (локальная полночь) или null. */
export function parseNoteDate(basename: string): Date | null {
	const name = basename ?? '';
	const iso = /(?:^|[^\d])(\d{4})-(\d{2})-(\d{2})(?:[^\d]|$)/.exec(name);
	if (iso) {
		const y = Number(iso[1]);
		const m = Number(iso[2]);
		const d = Number(iso[3]);
		const date = new Date(y, m - 1, d);
		if (date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d) return date;
	}
	const ru = /(?:^|[^\d])(\d{2})\.(\d{2})\.(\d{4})(?:[^\d]|$)/.exec(name);
	if (ru) {
		const d = Number(ru[1]);
		const m = Number(ru[2]);
		const y = Number(ru[3]);
		const date = new Date(y, m - 1, d);
		if (date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d) return date;
	}
	return null;
}

export function formatIsoDate(date: Date): string {
	const pad = (n: number): string => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Отбирает заметки за период по дате в имени файла (YYYY-MM-DD / DD.MM.YYYY).
 * folder — необязательная папка (путь без ведущих/хвостовых слэшей).
 */
export function collectPeriodNotes(
	files: ReviewFile[],
	preset: ReviewPreset,
	options: { folder?: string; now?: Date } = {},
): CollectedReviewNote[] {
	const range = resolvePeriod(preset, options.now ?? new Date());
	const folder = (options.folder ?? '')
		.trim()
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '')
		.toLowerCase();
	const out: CollectedReviewNote[] = [];
	for (const file of files) {
		const path = (file.path ?? '').replace(/\\/g, '/');
		if (folder && !path.toLowerCase().startsWith(`${folder}/`)) continue;
		const date = parseNoteDate(file.basename);
		if (!date) continue;
		if (date.getTime() < range.start.getTime() || date.getTime() > range.end.getTime()) continue;
		out.push({ path, basename: file.basename, date });
	}
	return out.sort((a, b) => a.date.getTime() - b.date.getTime() || a.path.localeCompare(b.path));
}

export function buildReviewMessages(params: {
	periodLabel: string;
	notes: Array<{ path: string; basename: string; content: string }>;
	extraInstruction?: string;
	now?: Date;
	maxChars?: number;
}): ApiMessage[] {
	const maxChars = Math.max(2000, params.maxChars ?? 24000);
	const notes = params.notes;
	const perNote = Math.max(500, Math.floor(maxChars / Math.max(1, notes.length)));
	const blocks = notes.map((n) => {
		const body = (n.content ?? '').trim() || '—';
		return `### ${n.basename} (${n.path})\n\n${truncateText(body, perNote)}`;
	});
	const parts = [
		t('prompt.review.period', { period: params.periodLabel }),
		t('prompt.review.today', { date: formatDate(params.now ?? new Date()) }),
	];
	const extra = (params.extraInstruction ?? '').trim();
	if (extra) parts.push(t('prompt.review.extra', { extra }));
	parts.push(t('prompt.review.notes'), blocks.join('\n\n---\n\n'));
	return [
		{ role: 'system', content: t('prompt.review.system') },
		{ role: 'user', content: parts.join('\n\n') },
	];
}
