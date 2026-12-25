import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import { DEFAULT_SETTINGS } from '../src/types';
import {
	createDefaultProfiles,
	findProfileByAlias,
	isValidAlias,
	normalizeAlias,
	normalizeProfiles,
	profileIdForAlias,
	suggestProfileAliases,
	validateProfile,
} from '../src/profiles';
import {
	buildInlineMessages,
	extractInlineCommand,
	parseInlineCommand,
	replaceInlineLine,
	stripInlineCommandLine,
} from '../src/inline';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

describe('model profiles', () => {
	it('creates default alias profiles for the main providers', () => {
		const profiles = createDefaultProfiles();
		expect(profiles.map((p) => p.alias)).toEqual(['Deep', 'GPT', 'Giga', 'Yandex', 'Local', 'OpenCode']);
		const giga = profiles.find((p) => p.alias === 'Giga');
		expect(giga?.provider).toBe('gigachat');
		expect(giga?.baseUrl).toContain('gigachat.devices.sberbank.ru');
		expect(profiles.find((p) => p.alias === 'Deep')?.baseUrl).toBe('https://api.deepseek.com/v1');
		expect(profiles.find((p) => p.alias === 'Local')?.baseUrl).toBe('http://localhost:11434/v1');
		expect(DEFAULT_SETTINGS.linkDepth).toBe(1);
	});

	it('validates aliases and normalizes leading @', () => {
		expect(normalizeAlias('  @Deep ')).toBe('Deep');
		expect(isValidAlias('Deep')).toBe(true);
		expect(isValidAlias('@deep_2')).toBe(true);
		expect(isValidAlias('Алиса-1')).toBe(true);
		expect(isValidAlias('with space')).toBe(false);
		expect(isValidAlias('')).toBe(false);
		expect(isValidAlias('x'.repeat(33))).toBe(false);
	});

	it('normalizes profiles from unknown JSON, skipping invalid and duplicate entries', () => {
		expect(normalizeProfiles(null)).toEqual([]);
		expect(normalizeProfiles([])).toEqual([]);
		const profiles = normalizeProfiles([
			{ alias: '@Deep', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', provider: 'openai', apiKeySecret: ' sec ' },
			{ alias: 'deep', baseUrl: 'https://dupe.example/v1', model: 'x' },
			{ alias: 'Bad Name', baseUrl: 'https://example.com/v1' },
			{ alias: 'NoUrl', baseUrl: 'ftp://example.com' },
			{ alias: 'Giga', baseUrl: 'https://gigachat.devices.sberbank.ru/api/v1', provider: 'gigachat', model: 'GigaChat' },
			{ alias: 'BrokenProvider', baseUrl: 'http://localhost:1234/v1', provider: 'weird' },
		]);
		expect(profiles).toHaveLength(3);
		expect(profiles[0]).toMatchObject({
			alias: 'Deep',
			provider: 'openai',
			model: 'deepseek-chat',
			apiKeySecret: 'sec',
		});
		expect(profiles[0].id).toBeTruthy();
		expect(profiles[1]).toMatchObject({ alias: 'Giga', provider: 'gigachat' });
		expect(profiles[2]).toMatchObject({ alias: 'BrokenProvider', provider: 'openai' });
	});

	it('generates unique ids for aliases', () => {
		expect(profileIdForAlias('Deep', [])).toBe('p-deep');
		expect(profileIdForAlias('Deep', ['p-deep'])).toBe('p-deep-2');
		expect(profileIdForAlias('Мой профиль', [])).toBe('p-мой-профиль');
	});

	it('finds profiles by alias case-insensitively and suggests aliases', () => {
		const profiles = createDefaultProfiles();
		expect(findProfileByAlias(profiles, '@deep')?.alias).toBe('Deep');
		expect(findProfileByAlias(profiles, 'OPENCODE')?.alias).toBe('OpenCode');
		expect(findProfileByAlias(profiles, 'missing')).toBeUndefined();

		expect(suggestProfileAliases(profiles, 'de').map((p) => p.alias)).toEqual(['Deep']);
		expect(suggestProfileAliases(profiles, '').map((p) => p.alias)).toEqual([
			'Deep',
			'Giga',
			'GPT',
			'Local',
			'OpenCode',
			'Yandex',
		]);
		expect(suggestProfileAliases(profiles, 'zzz')).toEqual([]);
	});

	it('validates alias, uniqueness and base URL', () => {
		const others = createDefaultProfiles();
		expect(validateProfile({ alias: 'New', baseUrl: 'https://example.com/v1' }, others)).toBeNull();
		expect(validateProfile({ alias: '', baseUrl: 'https://example.com/v1' }, others)).toBe('alias');
		expect(validateProfile({ alias: 'deep', baseUrl: 'https://example.com/v1' }, others)).toBe('duplicate');
		expect(validateProfile({ alias: 'Deep', baseUrl: 'https://example.com/v1', id: 'p-deep' }, others)).toBeNull();
		expect(validateProfile({ alias: 'New', baseUrl: 'not-a-url' }, others)).toBe('baseUrl');
	});
});

describe('inline @command parsing', () => {
	it('parses alias and instruction variants', () => {
		expect(parseInlineCommand('@Deep проанализируй заметку и предложи улучшение')).toEqual({
			alias: 'Deep',
			instruction: 'проанализируй заметку и предложи улучшение',
		});
		expect(parseInlineCommand('   @Deep: сделай короче  ')).toEqual({ alias: 'Deep', instruction: 'сделай короче' });
		expect(parseInlineCommand('@Deep, переведи на английский')).toEqual({
			alias: 'Deep',
			instruction: 'переведи на английский',
		});
		expect(parseInlineCommand('@Алиса-1 помоги')).toEqual({ alias: 'Алиса-1', instruction: 'помоги' });
		expect(parseInlineCommand('@Deep')).toBeNull();
		expect(parseInlineCommand('@Deep   ')).toBeNull();
		expect(parseInlineCommand('email@Deep сделай')).toBeNull();
		expect(parseInlineCommand('Обычная строка')).toBeNull();
	});

	it('strips the command line by index or by matching text', () => {
		const text = 'Первый\n@Deep сделай\nТретий';
		expect(stripInlineCommandLine(text, 1, '@Deep сделай')).toBe('Первый\nТретий');
		expect(stripInlineCommandLine(text, 0, '@Deep сделай')).toBe('Первый\nТретий');
		expect(stripInlineCommandLine('нет команды', -1, '@Deep сделай')).toBe('нет команды');
	});

	it('replaces the command line or inserts below it, preserving other lines', () => {
		const text = '# Заметка\n\n@Deep проанализируй\n\nОсновной текст';
		expect(replaceInlineLine(text, 2, '@Deep проанализируй', '## Анализ\n\n- пункт', 'replace')).toBe(
			'# Заметка\n\n## Анализ\n\n- пункт\n\nОсновной текст',
		);
		expect(replaceInlineLine(text, 2, '@Deep проанализируй', '## Анализ\n- пункт', 'below')).toBe(
			'# Заметка\n\n@Deep проанализируй\n\n## Анализ\n- пункт\n\nОсновной текст',
		);
		// Hint mismatch falls back to searching by line text.
		expect(replaceInlineLine(text, 99, '@Deep проанализируй', 'Готово', 'replace')).toBe(
			'# Заметка\n\nГотово\n\nОсновной текст',
		);
		expect(replaceInlineLine(text, 2, '@Deep удалено', 'Готово', 'replace')).toBeNull();
	});

	it('extracts the command from the cursor line and excludes it from whole-note context', () => {
		const text = '# Заметка\n\n@Deep проанализируй заметку\n\nТекст заметки.';
		const editor = makeEditor(text, 2, 8, '');
		const match = extractInlineCommand(editor);
		expect(match).toMatchObject({ line: 2, lineText: '@Deep проанализируй заметку', alias: 'Deep' });
		expect(match?.instruction).toBe('проанализируй заметку');
		expect(match?.context).toContain('Текст заметки.');
		expect(match?.context).not.toContain('@Deep');
	});

	it('uses selected text as context when a selection exists', () => {
		const text = '@Deep перепиши\nПервый абзац.\nВторой абзац.';
		const editor = makeEditor(text, 0, 5, 'Второй абзац.');
		const match = extractInlineCommand(editor);
		expect(match?.alias).toBe('Deep');
		expect(match?.context).toBe('Второй абзац.');

		// Selected text containing both the command line and text: command line is removed.
		const selectedBoth = makeEditor(text, 0, 3, '@Deep перепиши\nПервый абзац.');
		const both = extractInlineCommand(selectedBoth);
		expect(both?.context).toBe('Первый абзац.');
	});

	it('returns null when there is no command on the line or in the selection', () => {
		expect(extractInlineCommand(makeEditor('Просто текст\nЕщё строка', 1, 3, ''))).toBeNull();
	});
});

describe('inline prompt messages', () => {
	it('includes instruction, note info, today and context; handles empty context', () => {
		const messages = buildInlineMessages({
			alias: 'Deep',
			instruction: 'проанализируй заметку',
			context: 'Текст заметки',
			noteName: 'Project',
			notePath: 'Notes/Project.md',
			today: '25.12.2026',
		});
		expect(messages[0].role).toBe('system');
		expect(String(messages[0].content)).toContain('command line like "@Alias instruction"');
		const user = String(messages[1].content);
		expect(user).toContain('Command (@Deep): проанализируй заметку');
		expect(user).toContain('Note: "Project" (Notes/Project.md)');
		expect(user).toContain('Today: 25.12.2026.');
		expect(user).toContain('Текст заметки');

		const empty = buildInlineMessages({
			alias: 'Deep',
			instruction: 'придумай идею',
			context: '',
			noteName: 'Empty',
			notePath: 'Empty.md',
		});
		expect(String(empty[1].content)).toContain('Context is empty');
	});
});

function makeEditor(text: string, cursorLine: number, cursorCh: number, selection: string) {
	const lines = text.split('\n');
	return {
		getValue: () => text,
		getLine: (n: number) => lines[n] ?? '',
		getCursor: () => ({ line: cursorLine, ch: cursorCh }),
		getSelection: () => selection,
	};
}
