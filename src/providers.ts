import { AiNotesSettings, ProviderId } from './types';
import { t } from './i18n';

export type PresetId =
	| 'openai'
	| 'deepseek'
	| 'openrouter'
	| 'yandex'
	| 'gigachat'
	| 'ollama'
	| 'lmstudio'
	| 'opencode'
	| 'custom';

export interface ProviderPreset {
	id: Exclude<PresetId, 'custom'>;
	provider: ProviderId;
	baseUrl: string;
	model: string;
	embeddingsModel: string;
}

/**
 * Пресеты провайдеров. Модели и URL можно менять вручную после выбора пресета —
 * тогда в списке отображается «Другой / вручную».
 */
export const PROVIDER_PRESETS: Record<Exclude<PresetId, 'custom'>, ProviderPreset> = {
	openai: {
		id: 'openai',
		provider: 'openai',
		baseUrl: 'https://api.openai.com/v1',
		model: 'gpt-4o-mini',
		embeddingsModel: 'text-embedding-3-small',
	},
	deepseek: {
		id: 'deepseek',
		provider: 'openai',
		baseUrl: 'https://api.deepseek.com/v1',
		model: 'deepseek-chat',
		embeddingsModel: '',
	},
	openrouter: {
		id: 'openrouter',
		provider: 'openai',
		baseUrl: 'https://openrouter.ai/api/v1',
		model: 'openai/gpt-4o-mini',
		embeddingsModel: '',
	},
	yandex: {
		id: 'yandex',
		provider: 'openai',
		baseUrl: 'https://llm.api.cloud.yandex.net/v1',
		model: 'gpt://<folder_id>/yandexgpt-lite/latest',
		embeddingsModel: '',
	},
	gigachat: {
		id: 'gigachat',
		provider: 'gigachat',
		baseUrl: 'https://gigachat.devices.sberbank.ru/api/v1',
		model: 'GigaChat',
		embeddingsModel: '',
	},
	ollama: {
		id: 'ollama',
		provider: 'openai',
		baseUrl: 'http://localhost:11434/v1',
		model: 'qwen2.5',
		embeddingsModel: 'nomic-embed-text',
	},
	lmstudio: {
		id: 'lmstudio',
		provider: 'openai',
		baseUrl: 'http://localhost:1234/v1',
		model: '',
		embeddingsModel: '',
	},
	opencode: {
		id: 'opencode',
		provider: 'openai',
		baseUrl: 'http://127.0.0.1:8765/v1',
		model: '',
		embeddingsModel: '',
	},
};

export const PRESET_IDS: PresetId[] = [
	'openai',
	'deepseek',
	'openrouter',
	'yandex',
	'gigachat',
	'ollama',
	'lmstudio',
	'opencode',
	'custom',
];

function normUrl(url: string): string {
	return (url ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

/** Определяет выбранный пресет по текущим baseUrl и provider. */
export function detectProviderPreset(settings: Pick<AiNotesSettings, 'baseUrl' | 'provider'>): PresetId {
	const url = normUrl(settings.baseUrl);
	const provider: ProviderId = settings.provider === 'gigachat' ? 'gigachat' : 'openai';
	for (const id of PRESET_IDS) {
		if (id === 'custom') continue;
		const preset = PROVIDER_PRESETS[id];
		if (preset.provider === provider && normUrl(preset.baseUrl) === url) return id;
	}
	return 'custom';
}

/** Применяет пресет к настройкам (мутирует). false — если пресет неизвестен. */
export function applyProviderPreset(settings: AiNotesSettings, id: string): boolean {
	if (id === 'custom') return true;
	if (!PRESET_IDS.includes(id as PresetId)) return false;
	const preset = PROVIDER_PRESETS[id as Exclude<PresetId, 'custom'>];
	settings.provider = preset.provider;
	settings.baseUrl = preset.baseUrl;
	settings.model = preset.model;
	settings.embeddingsModel = preset.embeddingsModel;
	return true;
}

/** Опции для выпадающего списка пресетов (локализованные подписи). */
export function getPresetOptions(): Record<string, string> {
	const options: Record<string, string> = {};
	for (const id of PRESET_IDS) options[id] = t(`presets.${id}`);
	return options;
}
