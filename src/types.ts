import { Locale, t } from './i18n';

export type FormatId = 'checklist' | 'ideas' | 'summary' | 'custom';

export interface AiNotesSettings {
	baseUrl: string;
	/** Имя секрета в Obsidian SecretStorage (не сам ключ). */
	apiKeySecret: string;
	model: string;
	temperature: number;
	sendTemperature: boolean;
	maxTokens: number;
	streaming: boolean;
	timeoutSec: number;
	contextChars: number;
	saveChatHistory: boolean;
	semanticSearch: boolean;
	embeddingsModel: string;
	chatExportFolder: string;
	language: 'auto' | Locale;
	addHeading: boolean;
	headingTemplate: string;
}

export const DEFAULT_SETTINGS: AiNotesSettings = {
	baseUrl: 'https://api.openai.com/v1',
	apiKeySecret: '',
	model: 'gpt-4o-mini',
	temperature: 0.4,
	sendTemperature: true,
	maxTokens: 0,
	streaming: true,
	timeoutSec: 120,
	contextChars: 16000,
	saveChatHistory: true,
	semanticSearch: false,
	embeddingsModel: 'text-embedding-3-small',
	chatExportFolder: 'AI Chats',
	language: 'auto',
	addHeading: true,
	headingTemplate: '',
};

/** Настройки, необходимые для запроса к API (ключ подставляется из SecretStorage). */
export interface AiConfig {
	baseUrl: string;
	apiKey: string;
	model: string;
	temperature: number;
	sendTemperature: boolean;
	maxTokens: number;
	streaming: boolean;
	timeoutSec: number;
}

export interface FormatDef {
	id: FormatId;
	label: string;
	headingLabel: string;
	instruction: string;
}

export const FORMAT_IDS: FormatId[] = ['checklist', 'ideas', 'summary', 'custom'];

export function getFormat(id: FormatId): FormatDef {
	const safe: FormatId = FORMAT_IDS.includes(id) ? id : 'checklist';
	return {
		id: safe,
		label: t(`format.${safe}.label`),
		headingLabel: t(`format.${safe}.heading`),
		instruction: safe === 'custom' ? '' : t(`format.${safe}.instruction`),
	};
}

export interface ChatMessage {
	role: 'user' | 'assistant';
	content: string;
	/** Пути заметок (без .md), использованных как контекст. */
	sources?: string[];
	/** Сообщение об ошибке — не отправляется в API и не сохраняется. */
	error?: boolean;
}

export type ChatContextMode = 'current' | 'selection' | 'vault' | 'none';
