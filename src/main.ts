import { MarkdownView, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import {
	AiConfig,
	AiNotesSettings,
	ChatContextMode,
	ChatMessage,
	DEFAULT_SETTINGS,
} from './types';
import { detectLocale, Locale, setLocale, t } from './i18n';
import { VaultIndex } from './retrieval';
import { AiNotesSettingTab } from './settings';
import { ProcessModal } from './modals';
import { AiChatView, VIEW_TYPE_AI_CHAT } from './chatView';
import { clamp, sanitizeNoteParts } from './utils';

const SECRET_STORAGE_ID = 'ai-notes-assistant-api-key';
const MAX_STORED_CHAT_MESSAGES = 40;

const SETTING_KEYS: Array<keyof AiNotesSettings> = [
	'baseUrl',
	'apiKeySecret',
	'model',
	'temperature',
	'sendTemperature',
	'maxTokens',
	'streaming',
	'timeoutSec',
	'contextChars',
	'saveChatHistory',
	'language',
	'addHeading',
	'headingTemplate',
];

interface RawData extends Partial<AiNotesSettings> {
	/** Устаревшее поле: ключ лежал открытым текстом в data.json. */
	apiKey?: unknown;
	chatHistory?: unknown;
}

function normalizeChatHistory(raw: unknown): ChatMessage[] {
	if (!Array.isArray(raw)) return [];
	const out: ChatMessage[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const obj = item as Record<string, unknown>;
		if (obj.role !== 'user' && obj.role !== 'assistant') continue;
		if (typeof obj.content !== 'string' || !obj.content) continue;
		const msg: ChatMessage = { role: obj.role, content: obj.content };
		if (Array.isArray(obj.sources)) {
			msg.sources = obj.sources.filter((s): s is string => typeof s === 'string');
		}
		out.push(msg);
	}
	return out.slice(-MAX_STORED_CHAT_MESSAGES);
}

export default class AiNotesPlugin extends Plugin {
	settings: AiNotesSettings = { ...DEFAULT_SETTINGS };
	chatHistory: ChatMessage[] = [];
	readonly index = new VaultIndex();
	private lastMarkdownView: MarkdownView | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.applyLocale();

		this.registerView(VIEW_TYPE_AI_CHAT, (leaf) => new AiChatView(leaf, this));

		this.addRibbonIcon('sparkles', t('ribbon.addNotes'), () => {
			this.openProcessModal(this.getSelectedText());
		});
		this.addRibbonIcon('message-square', t('ribbon.chat'), () => {
			void this.activateChatView();
		});

		this.addCommand({
			id: 'open-notes-builder',
			name: t('cmd.openBuilder'),
			callback: () => this.openProcessModal(this.getSelectedText()),
		});
		this.addCommand({
			id: 'process-selection',
			name: t('cmd.processSelection'),
			editorCallback: (editor) => this.openProcessModal(editor.getSelection()),
		});
		this.addCommand({
			id: 'open-chat',
			name: t('cmd.openChat'),
			callback: () => {
				void this.activateChatView();
			},
		});

		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu, editor) => {
				const selection = editor.getSelection();
				if (!selection || !selection.trim()) return;
				menu.addItem((item) =>
					item
						.setTitle(t('menu.processSelection'))
						.setIcon('sparkles')
						.onClick(() => this.openProcessModal(selection)),
				);
				menu.addItem((item) =>
					item
						.setTitle(t('menu.chatSelection'))
						.setIcon('message-square')
						.onClick(() => {
							void this.activateChatView('selection');
						}),
				);
			}),
		);

		this.registerEvent(
			this.app.workspace.on('active-leaf-change', (leaf) => {
				if (leaf?.view instanceof MarkdownView) this.lastMarkdownView = leaf.view;
			}),
		);
		this.app.workspace.onLayoutReady(() => {
			const active = this.app.workspace.getActiveViewOfType(MarkdownView);
			if (active) this.lastMarkdownView = active;
		});

		this.addSettingTab(new AiNotesSettingTab(this.app, this));
	}

	onunload(): void {
		// Представление чата отвязывается Obsidian автоматически при выгрузке плагина.
	}

	applyLocale(): void {
		const lang: Locale = this.settings.language === 'auto' ? detectLocale() : this.settings.language;
		setLocale(lang);
	}

	/** Последний активный редактор Markdown — работает, даже когда фокус в боковой панели чата. */
	getMarkdownViewForContext(): MarkdownView | null {
		const active = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (active) {
			this.lastMarkdownView = active;
			return active;
		}
		const leaves = this.app.workspace.getLeavesOfType('markdown');
		const last = this.lastMarkdownView;
		if (last && leaves.some((leaf) => leaf.view === last)) {
			return last;
		}
		// Плагин только что загрузился, а фокус уже в панели чата: берём открытую заметку.
		const activeFile = this.app.workspace.getActiveFile();
		const candidates = leaves
			.map((leaf) => leaf.view)
			.filter((view): view is MarkdownView => view instanceof MarkdownView);
		const byActiveFile = activeFile ? candidates.find((view) => view.file?.path === activeFile.path) : undefined;
		const visible = candidates.find((view) => view.containerEl.offsetParent !== null);
		const chosen = byActiveFile ?? visible ?? candidates[0];
		if (chosen) {
			this.lastMarkdownView = chosen;
			return chosen;
		}
		return null;
	}

	getSelectedText(): string {
		const view = this.getMarkdownViewForContext();
		return view?.editor.getSelection() ?? '';
	}

	openProcessModal(initialText = ''): void {
		new ProcessModal(this.app, this, { text: initialText }).open();
	}

	async activateChatView(mode?: ChatContextMode): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_AI_CHAT)[0];
		if (!leaf) {
			const right = workspace.getRightLeaf(false);
			if (!right) {
				new Notice(t('notice.rightSidebarFail'));
				return;
			}
			await right.setViewState({ type: VIEW_TYPE_AI_CHAT, active: true });
			leaf = right;
		}
		await workspace.revealLeaf(leaf);
		if (leaf.view instanceof AiChatView) {
			if (mode) leaf.view.setMode(mode);
			leaf.view.focusInput();
		}
	}

	/** Ключ API хранится в SecretStorage Obsidian; settings хранят только имя секрета. */
	getApiKey(): string {
		const id = (this.settings.apiKeySecret ?? '').trim();
		if (!id) return '';
		try {
			return this.app.secretStorage?.getSecret(id)?.trim() ?? '';
		} catch {
			return '';
		}
	}

	getAiConfig(): AiConfig {
		return {
			baseUrl: this.settings.baseUrl,
			apiKey: this.getApiKey(),
			model: this.settings.model,
			temperature: this.settings.temperature,
			sendTemperature: this.settings.sendTemperature,
			maxTokens: this.settings.maxTokens,
			streaming: this.settings.streaming,
			timeoutSec: this.settings.timeoutSec,
		};
	}

	/** Создаёт заметку по имени (можно с папками через «/»). Если уже существует — возвращает её. */
	async createNote(rawName: string): Promise<TFile> {
		const parts = sanitizeNoteParts(rawName);
		const path = normalizePath(`${parts.join('/')}.md`);
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) return existing;
		if (existing) throw new Error(t('note.error.existsFolder'));

		let current = '';
		for (let i = 0; i < parts.length - 1; i++) {
			current = current ? `${current}/${parts[i]}` : parts[i];
			if (!this.app.vault.getAbstractFileByPath(current)) {
				try {
					await this.app.vault.createFolder(current);
				} catch (e) {
					if (!this.app.vault.getAbstractFileByPath(current)) throw e;
				}
			}
		}
		return await this.app.vault.create(path, '');
	}

	async loadSettings(): Promise<void> {
		const raw = (await this.loadData()) as RawData | null;
		const data: RawData = raw ?? {};
		const clean: Partial<AiNotesSettings> = {};
		for (const key of SETTING_KEYS) {
			if (key in data && data[key] !== undefined) {
				(clean as Record<string, unknown>)[key] = data[key];
			}
		}
		this.settings = { ...DEFAULT_SETTINGS, ...clean };

		// Приводим числовые/строковые поля к безопасным значениям.
		const temp = Number(this.settings.temperature);
		this.settings.temperature = Number.isFinite(temp) ? clamp(temp, 0, 1) : DEFAULT_SETTINGS.temperature;
		const timeout = Number(this.settings.timeoutSec);
		this.settings.timeoutSec = Number.isFinite(timeout)
			? Math.round(clamp(timeout, 5, 600))
			: DEFAULT_SETTINGS.timeoutSec;
		const context = Number(this.settings.contextChars);
		this.settings.contextChars = Number.isFinite(context)
			? Math.round(clamp(context, 2000, 100000))
			: DEFAULT_SETTINGS.contextChars;
		const maxTokens = Number(this.settings.maxTokens);
		this.settings.maxTokens = Number.isFinite(maxTokens) ? Math.max(0, Math.round(maxTokens)) : 0;
		this.settings.sendTemperature = this.settings.sendTemperature !== false;
		this.settings.streaming = this.settings.streaming !== false;
		this.settings.saveChatHistory = this.settings.saveChatHistory !== false;
		this.settings.addHeading = this.settings.addHeading !== false;
		this.settings.language = this.settings.language === 'ru' || this.settings.language === 'en' ? this.settings.language : 'auto';
		this.settings.headingTemplate = typeof this.settings.headingTemplate === 'string' ? this.settings.headingTemplate : '';
		this.settings.baseUrl = typeof this.settings.baseUrl === 'string' ? this.settings.baseUrl.trim() : DEFAULT_SETTINGS.baseUrl;
		this.settings.model = typeof this.settings.model === 'string' ? this.settings.model.trim() : DEFAULT_SETTINGS.model;
		this.settings.apiKeySecret = typeof this.settings.apiKeySecret === 'string' ? this.settings.apiKeySecret.trim() : '';

		// Миграция старого ключа из data.json в SecretStorage.
		let needsSave = 'apiKey' in data;
		const legacyKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
		if (legacyKey) {
			try {
				if (!this.getApiKeyById(SECRET_STORAGE_ID)) {
					this.app.secretStorage.setSecret(SECRET_STORAGE_ID, legacyKey);
				}
				if (!this.settings.apiKeySecret) this.settings.apiKeySecret = SECRET_STORAGE_ID;
			} catch {
				// если SecretStorage недоступен — ключ будет потерян, но в data.json его не оставляем
			}
		}

		this.chatHistory = this.settings.saveChatHistory ? normalizeChatHistory(data.chatHistory) : [];
		if (needsSave) await this.saveSettings();
	}

	private getApiKeyById(id: string): string {
		try {
			return this.app.secretStorage?.getSecret(id)?.trim() ?? '';
		} catch {
			return '';
		}
	}

	async saveSettings(): Promise<void> {
		const payload: Record<string, unknown> = { ...this.settings };
		if (this.settings.saveChatHistory && this.chatHistory.length > 0) {
			payload.chatHistory = this.chatHistory.slice(-MAX_STORED_CHAT_MESSAGES);
		}
		await this.saveData(payload);
	}

	async persistChatHistory(): Promise<void> {
		if (this.chatHistory.length > MAX_STORED_CHAT_MESSAGES) {
			this.chatHistory.splice(0, this.chatHistory.length - MAX_STORED_CHAT_MESSAGES);
		}
		await this.saveSettings();
	}
}
