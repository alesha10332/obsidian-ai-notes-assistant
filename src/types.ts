import { Locale, t } from './i18n';

export type ProviderId = 'openai' | 'gigachat';

export type FormatId =
	| 'checklist'
	| 'tasks'
	| 'ideas'
	| 'summary'
	| 'table'
	| 'sop'
	| 'decision'
	| 'letter'
	| 'custom'
	| 'review'
	| 'audit'
	| 'inline';

/** Профиль модели для инлайн-команд в заметке: @Алиас инструкция. */
export interface ModelProfile {
	id: string;
	/** Алиас без @, например Deep. Уникален без учёта регистра. */
	alias: string;
	provider: ProviderId;
	baseUrl: string;
	model: string;
	/** Имя секрета в SecretStorage (не сам ключ); пусто — без ключа (локальные/мост). */
	apiKeySecret: string;
}

export interface AiNotesSettings {
	baseUrl: string;
	/** Провайдер: OpenAI-совместимый или GigaChat (OAuth-обмен ключа на токен). */
	provider: ProviderId;
	/** Строгий локальный режим: разрешены только localhost / 127.0.0.1 / ::1. */
	localOnly: boolean;
	/** Имя секрета в Obsidian SecretStorage (не сам ключ). */
	apiKeySecret: string;
	model: string;
	temperature: number;
	sendTemperature: boolean;
	maxTokens: number;
	streaming: boolean;
	timeoutSec: number;
	contextChars: number;
	/** Глубина обхода связанных заметок по вики-ссылкам для контекста чата и @-команд (0–3). */
	linkDepth: number;
	saveChatHistory: boolean;
	semanticSearch: boolean;
	embeddingsModel: string;
	chatExportFolder: string;
	language: 'auto' | Locale;
	addHeading: boolean;
	headingTemplate: string;
	/** Профили моделей для @-команд в заметках. */
	profiles: ModelProfile[];
}

export const DEFAULT_SETTINGS: AiNotesSettings = {
	baseUrl: 'https://api.openai.com/v1',
	provider: 'openai',
	localOnly: false,
	apiKeySecret: '',
	model: 'gpt-4o-mini',
	temperature: 0.4,
	sendTemperature: true,
	maxTokens: 0,
	streaming: true,
	timeoutSec: 120,
	contextChars: 16000,
	linkDepth: 1,
	saveChatHistory: true,
	semanticSearch: false,
	embeddingsModel: 'text-embedding-3-small',
	chatExportFolder: 'AI Chats',
	language: 'auto',
	addHeading: true,
	headingTemplate: '',
	profiles: [],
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
	provider?: ProviderId;
	localOnly?: boolean;
}

export interface FormatDef {
	id: FormatId;
	label: string;
	headingLabel: string;
	instruction: string;
}

/** Форматы, доступные в конструкторе заметок (порядок в списке). */
export const FORMAT_IDS: FormatId[] = [
	'checklist',
	'tasks',
	'ideas',
	'summary',
	'table',
	'sop',
	'decision',
	'letter',
	'custom',
];

/** Все форматы, включая служебные (итоги периода, аудит, инлайн-правка). */
export const ALL_FORMAT_IDS: FormatId[] = [...FORMAT_IDS, 'review', 'audit', 'inline'];

export function getFormat(id: FormatId): FormatDef {
	const safe: FormatId = ALL_FORMAT_IDS.includes(id) ? id : 'checklist';
	const internal = safe === 'custom' || safe === 'review' || safe === 'audit' || safe === 'inline';
	return {
		id: safe,
		label: t(`format.${safe}.label`),
		headingLabel: t(`format.${safe}.heading`),
		instruction: internal ? '' : t(`format.${safe}.instruction`),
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
