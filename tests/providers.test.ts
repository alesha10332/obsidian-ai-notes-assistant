import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import { FORMAT_IDS, getFormat } from '../src/types';
import { applyProviderPreset, detectProviderPreset, getPresetOptions, PROVIDER_PRESETS } from '../src/providers';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

describe('formats 1.2', () => {
	it('exposes new builder formats and internal formats', () => {
		expect(FORMAT_IDS).toEqual([
			'checklist',
			'tasks',
			'ideas',
			'summary',
			'table',
			'sop',
			'decision',
			'letter',
			'custom',
		]);
		expect(getFormat('tasks').label).toBe('Tasks (Obsidian Tasks)');
		expect(getFormat('tasks').instruction).toContain('Obsidian Tasks');
		expect(getFormat('table').instruction).toContain('Markdown table');
		expect(getFormat('sop').label).toBe('SOP / Procedure');
		expect(getFormat('decision').label).toBe('Decision record');
		expect(getFormat('letter').label).toBe('Letter / message');
		const review = getFormat('review');
		expect(review.label).toBe('Period review');
		expect(review.instruction).toBe('');
		const audit = getFormat('audit');
		expect(audit.label).toBe('Note audit');
		expect(audit.instruction).toBe('');
	});

	it('falls back to checklist for unknown format ids', () => {
		expect(getFormat('nope' as never).id).toBe('checklist');
	});

	it('localizes format labels in Russian', () => {
		setLocale('ru');
		expect(getFormat('table').label).toBe('Таблица');
		expect(getFormat('tasks').label).toBe('Задачи (Obsidian Tasks)');
	});
});

describe('provider presets', () => {
	it('applies a preset and detects it afterwards', () => {
		const settings = {
			baseUrl: 'https://api.openai.com/v1',
			provider: 'openai' as const,
			model: 'old',
			embeddingsModel: 'old-embed',
		};
		expect(detectProviderPreset(settings)).toBe('openai');

		expect(applyProviderPreset(settings as never, 'gigachat')).toBe(true);
		expect(settings.provider).toBe('gigachat');
		expect(settings.baseUrl).toBe(PROVIDER_PRESETS.gigachat.baseUrl);
		expect(settings.model).toBe('GigaChat');
		expect(settings.embeddingsModel).toBe('');
		expect(detectProviderPreset(settings)).toBe('gigachat');

		expect(applyProviderPreset(settings as never, 'ollama')).toBe(true);
		expect(settings.provider).toBe('openai');
		expect(settings.baseUrl).toBe('http://localhost:11434/v1');
		expect(settings.model).toBe('qwen2.5');
		expect(settings.embeddingsModel).toBe('nomic-embed-text');
		expect(detectProviderPreset(settings)).toBe('ollama');
	});

	it('ignores trailing slashes/case in base URL and returns custom otherwise', () => {
		expect(
			detectProviderPreset({ baseUrl: 'HTTPS://API.OPENAI.COM/v1///', provider: 'openai' }),
		).toBe('openai');
		expect(detectProviderPreset({ baseUrl: 'https://example.com/v1', provider: 'openai' })).toBe('custom');
		// Same URL but wrong provider is not the preset.
		expect(detectProviderPreset({ baseUrl: PROVIDER_PRESETS.gigachat.baseUrl, provider: 'openai' })).toBe('custom');
	});

	it('keeps settings for custom preset and rejects unknown ids', () => {
		const settings = {
			baseUrl: 'https://example.com/v1',
			provider: 'openai' as const,
			model: 'custom-model',
			embeddingsModel: 'custom-embed',
		};
		expect(applyProviderPreset(settings as never, 'custom')).toBe(true);
		expect(settings.baseUrl).toBe('https://example.com/v1');
		expect(settings.model).toBe('custom-model');
		expect(applyProviderPreset(settings as never, 'nope')).toBe(false);
	});

	it('returns localized dropdown options', () => {
		const en = getPresetOptions();
		expect(en.gigachat).toBe('GigaChat (Sber)');
		expect(en.opencode).toBe('OpenCode bridge (local)');
		expect(en.custom).toBe('Other / custom');
		setLocale('ru');
		const ru = getPresetOptions();
		expect(ru.opencode).toBe('Мост OpenCode (локально)');
		expect(ru.custom).toBe('Другой / вручную');
	});
});
