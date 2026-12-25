import { afterEach, describe, expect, it } from 'vitest';
import { getTemplate, getTemplates } from '../src/templates';
import { setLocale } from '../src/i18n';

afterEach(() => setLocale('en'));

describe('prompt templates', () => {
	it('provides localized templates in both languages', () => {
		for (const locale of ['en', 'ru'] as const) {
			setLocale(locale);
			const templates = getTemplates();
			expect(templates.map((t) => t.id)).toEqual(['meeting', 'risks', 'actions', 'ideas', 'summary']);
			for (const tpl of templates) {
				expect(tpl.label.length).toBeGreaterThan(2);
				expect(tpl.instruction.length).toBeGreaterThan(40);
				expect(tpl.format).toBe('custom');
			}
			expect(getTemplate('meeting')?.label).toBe(locale === 'ru' ? 'Протокол встречи' : 'Meeting notes');
		}
	});

	it('returns undefined for unknown templates', () => {
		expect(getTemplate('nope')).toBeUndefined();
	});
});
