import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import { buildAuditMessages, extractWikiLinks, findBrokenWikiLinks } from '../src/audit';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

describe('audit helpers', () => {
	it('extracts wiki link targets and skips code, empty targets and external protocols', () => {
		const content = [
			'See [[Project]], [[Folder/Note|Alias]], [[Note#Heading]], ![[image.png]] and [[#SamePage]].',
			'External [[https://example.com]] and [[mailto:a@b.c]] ignored.',
			'Inline code `[[CodeLink]]` and block:',
			'```',
			'[[FencedLink]]',
			'```',
		].join('\n');
		expect(extractWikiLinks(content)).toEqual(['Project', 'Folder/Note', 'Note', 'image.png']);
	});

	it('finds broken links by basename or path', () => {
		const files = [
			{ path: 'Notes/Project.md', basename: 'Project' },
			{ path: 'Archive/Old.md', basename: 'Old' },
			{ path: 'Assets/logo.png', basename: 'logo' },
		];
		const content = [
			'[[Project]] and [[Notes/Project|alias]] and [[Old#part]] and [[Assets/logo.png|logo]] are fine.',
			'[[Missing]] and [[Projects/Gone]] and [[missing]] are broken.',
		].join('\n');
		expect(findBrokenWikiLinks(content, files)).toEqual(['Missing', 'Projects/Gone']);
	});

	it('builds audit messages with note info, local link check and extra instruction', () => {
		const broken = buildAuditMessages({
			notePath: 'SOP/Приёмка.md',
			title: 'Приёмка',
			content: '# Приёмка\n\nСмотри [[Регламент]] и [[Потерянная]].',
			existingFiles: [{ path: 'SOP/Регламент.md', basename: 'Регламент' }],
			extraInstruction: 'Проверь критерии готовности',
		});
		expect(broken[0].role).toBe('system');
		expect(String(broken[0].content)).toContain('auditor');
		const user = String(broken[1].content);
		expect(user).toContain('SOP/Приёмка.md');
		expect(user).toContain('broken links found — [[Потерянная]]');
		expect(user).toContain('Проверь критерии готовности');
		expect(user).toContain('# Приёмка');

		const ok = buildAuditMessages({
			notePath: 'A.md',
			title: 'A',
			content: 'Ссылка [[B]].',
			existingFiles: [{ path: 'B.md', basename: 'B' }],
		});
		expect(String(ok[1].content)).toContain('no broken links found');
	});
});
