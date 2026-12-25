import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import {
	buildReviewMessages,
	collectPeriodNotes,
	formatIsoDate,
	parseNoteDate,
	resolvePeriod,
} from '../src/review';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

function local(y: number, m: number, d: number, h = 0, min = 0, s = 0, ms = 0): Date {
	return new Date(y, m - 1, d, h, min, s, ms);
}

describe('period review', () => {
	it('resolves week periods Monday to Sunday in local time', () => {
		// Wednesday 2026-12-23
		const now = local(2026, 12, 23, 15, 30);
		const week = resolvePeriod('thisWeek', now);
		expect(week.start.getTime()).toBe(local(2026, 12, 21, 0, 0, 0, 0).getTime());
		expect(week.end.getTime()).toBe(local(2026, 12, 27, 23, 59, 59, 999).getTime());

		const lastWeek = resolvePeriod('lastWeek', now);
		expect(lastWeek.start.getTime()).toBe(local(2026, 12, 14).getTime());
		expect(lastWeek.end.getTime()).toBe(local(2026, 12, 20, 23, 59, 59, 999).getTime());

		// Sunday belongs to the week that started on Monday.
		const sunday = local(2026, 12, 27, 10);
		expect(resolvePeriod('thisWeek', sunday).start.getTime()).toBe(local(2026, 12, 21).getTime());
	});

	it('resolves rolling and month periods', () => {
		const now = local(2026, 12, 25, 9);
		const last7 = resolvePeriod('last7', now);
		expect(last7.start.getTime()).toBe(local(2026, 12, 19).getTime());
		expect(last7.end.getTime()).toBe(local(2026, 12, 25, 23, 59, 59, 999).getTime());

		const last30 = resolvePeriod('last30', now);
		expect(last30.start.getTime()).toBe(local(2026, 11, 26).getTime());

		const month = resolvePeriod('thisMonth', now);
		expect(month.start.getTime()).toBe(local(2026, 12, 1).getTime());
		expect(month.end.getTime()).toBe(local(2026, 12, 31, 23, 59, 59, 999).getTime());
	});

	it('parses dates from note names (ISO and DD.MM.YYYY)', () => {
		expect(formatIsoDate(parseNoteDate('2026-12-25')!)).toBe('2026-12-25');
		expect(formatIsoDate(parseNoteDate('Daily 2026-12-25 Fri')!)).toBe('2026-12-25');
		expect(formatIsoDate(parseNoteDate('25.12.2026')!)).toBe('2026-12-25');
		expect(formatIsoDate(parseNoteDate('Заметка 01.02.2026')!)).toBe('2026-02-01');
		expect(parseNoteDate('2026-02-30')).toBeNull();
		expect(parseNoteDate('32.12.2026')).toBeNull();
		expect(parseNoteDate('Project notes')).toBeNull();
	});

	it('collects daily notes in range, filters by folder, sorts by date', () => {
		const files = [
			{ path: 'Daily/2026-12-25.md', basename: '2026-12-25' },
			{ path: 'Daily/2026-12-21.md', basename: '2026-12-21' },
			{ path: 'Daily/2026-12-20.md', basename: '2026-12-20' },
			{ path: 'Daily/28.12.2026.md', basename: '28.12.2026' },
			{ path: 'Archive/2026-12-22.md', basename: '2026-12-22' },
			{ path: 'Daily/No date.md', basename: 'No date' },
		];
		const week = collectPeriodNotes(files, 'thisWeek', { now: local(2026, 12, 23, 12) });
		expect(week.map((n) => n.basename)).toEqual(['2026-12-21', '2026-12-22', '2026-12-25']);

		const daily = collectPeriodNotes(files, 'thisWeek', {
			folder: '/daily/',
			now: local(2026, 12, 23, 12),
		});
		expect(daily.map((n) => n.path)).toEqual(['Daily/2026-12-21.md', 'Daily/2026-12-25.md']);
	});

	it('builds localized review messages with notes, period and extra instruction', () => {
		const messages = buildReviewMessages({
			periodLabel: 'This week (Mon–Sun)',
			notes: [
				{ path: 'Daily/2026-12-21.md', basename: '2026-12-21', content: 'Сделал приёмку товара.' },
				{ path: 'Daily/2026-12-22.md', basename: '2026-12-22', content: 'Согласовал поставку.' },
			],
			extraInstruction: 'Выдели риски',
			now: local(2026, 12, 25, 10),
		});
		expect(messages[0].role).toBe('system');
		expect(String(messages[0].content)).toContain('period review');
		const user = String(messages[1].content);
		expect(user).toContain('Period: This week');
		expect(user).toContain('Today: 25.12.2026');
		expect(user).toContain('Выдели риски');
		expect(user).toContain('2026-12-21');
		expect(user).toContain('Сделал приёмку товара');
		expect(user).toContain('Согласовал поставку');
	});
});
