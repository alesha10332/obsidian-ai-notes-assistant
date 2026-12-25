import { afterEach, describe, expect, it } from 'vitest';
import { DICTIONARIES, setLocale, t } from '../src/i18n';

afterEach(() => setLocale('en'));

describe('i18n', () => {
	it('has identical key sets in Russian and English dictionaries', () => {
		const ruKeys = Object.keys(DICTIONARIES.ru).sort();
		const enKeys = Object.keys(DICTIONARIES.en).sort();
		expect(enKeys).toEqual(ruKeys);
		expect(ruKeys.length).toBeGreaterThan(100);
	});

	it('interpolates named parameters', () => {
		setLocale('en');
		expect(t('modal.error.noteGone', { path: 'a/b.md' })).toBe('Note "a/b.md" no longer exists.');
		setLocale('ru');
		expect(t('modal.error.noteGone', { path: 'a/b.md' })).toBe('Заметка «a/b.md» больше не существует.');
	});

	it('falls back to the key for unknown strings', () => {
		setLocale('en');
		expect(t('unknown.key')).toBe('unknown.key');
	});
});
