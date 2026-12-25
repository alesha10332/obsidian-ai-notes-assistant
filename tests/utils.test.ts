import { afterEach, describe, expect, it } from 'vitest';
import { appendToNote, buildInsertBlock, formatNow, sanitizeNoteParts, truncateText, wikiLinkForPath } from '../src/utils';
import { setLocale } from '../src/i18n';

const date = new Date(2026, 11, 25, 18, 5, 0);

afterEach(() => setLocale('en'));

describe('appendToNote', () => {
	it('appends to an empty note', () => {
		expect(appendToNote('', '## Block\n\n- [ ] A')).toBe('## Block\n\n- [ ] A\n');
	});
	it('separates blocks and trims trailing whitespace', () => {
		expect(appendToNote('Existing  \n\n', '- [ ] A')).toBe('Existing\n\n- [ ] A\n');
	});
	it('keeps single content when block is empty', () => {
		expect(appendToNote('Existing', '   ')).toBe('Existing\n');
	});
});

describe('buildInsertBlock', () => {
	it('builds a localized heading with date and content', () => {
		setLocale('en');
		const block = buildInsertBlock('- [ ] Task', 'checklist', { addHeading: true, headingTemplate: '' }, date);
		expect(block).toBe('## AI: Checklist — 25.12.2026 18:05\n\n- [ ] Task');
	});
	it('supports Russian labels and custom templates', () => {
		setLocale('ru');
		const block = buildInsertBlock('Идея', 'ideas', { addHeading: true, headingTemplate: '### {format} ({date})' }, date);
		expect(block).toBe('### Идеи (25.12.2026 18:05)\n\nИдея');
	});
	it('omits heading when disabled', () => {
		expect(buildInsertBlock('Body', 'summary', { addHeading: false, headingTemplate: 'X' }, date)).toBe('Body');
	});
});

describe('formatNow / truncateText / wikiLinkForPath', () => {
	it('formats date', () => {
		expect(formatNow(date)).toBe('25.12.2026 18:05');
	});
	it('truncates long text', () => {
		expect(truncateText('abcdefghij', 5)).toBe('abcde\n\n[…text truncated…]');
		expect(truncateText('abc', 5)).toBe('abc');
		expect(truncateText('abc', 0)).toBe('');
	});
	it('builds paths-qualified wiki links', () => {
		expect(wikiLinkForPath('folder/Note')).toBe('[[folder/Note|Note]]');
		expect(wikiLinkForPath('Note')).toBe('[[Note]]');
		expect(wikiLinkForPath('a/b/Note.md')).toBe('[[a/b/Note|Note]]');
	});
});

describe('sanitizeNoteParts', () => {
	it('normalizes folders and .md suffix', () => {
		expect(sanitizeNoteParts('  Папка / Новая заметка.md ')).toEqual(['Папка', 'Новая заметка']);
	});
	it('replaces invalid filename characters', () => {
		expect(sanitizeNoteParts('a:b*c?d"e<f>g|h')).toEqual(['a b c d e f g h']);
	});
	it('strips trailing dots and protects Windows reserved names', () => {
		expect(sanitizeNoteParts('CON')).toEqual(['CON_']);
		expect(sanitizeNoteParts('nul/note...')).toEqual(['nul_', 'note']);
	});
	it('rejects empty names and dot segments', () => {
		expect(() => sanitizeNoteParts('   ')).toThrow();
		expect(() => sanitizeNoteParts('.hidden')).toThrow();
		expect(() => sanitizeNoteParts('a/../b')).toThrow();
	});
});
