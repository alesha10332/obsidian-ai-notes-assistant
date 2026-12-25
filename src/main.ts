import { Editor, MarkdownView, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import {
	AiConfig,
	AiNotesSettings,
	ChatContextMode,
	ChatMessage,
	DEFAULT_SETTINGS,
	ModelProfile,
} from './types';
import { detectLocale, Locale, setLocale, t } from './i18n';
import { Embedder, VaultIndex, collectRelatedNotes } from './retrieval';
import { AiNotesSettingTab } from './settings';
import { ProcessModal } from './modals';
import { PeriodReviewModal } from './reviewModal';
import { AuditModal } from './auditModal';
import { RouteModal } from './routeModal';
import { AiChatView, VIEW_TYPE_AI_CHAT } from './chatView';
import { InlineProfileSuggest } from './inlineSuggest';
import { InlineRunModal } from './inlineRunModal';
import { extractInlineCommand, replaceInlineLine } from './inline';
import { createDefaultProfiles, findProfileByAlias, normalizeProfiles } from './profiles';
import { clamp, sanitizeNoteParts, truncateText } from './utils';
import {
	ChatSession,
	MAX_CHAT_SESSIONS,
	appendSessionMessage,
	chatExportFileName,
	createChatSession,
	exportSessionMarkdown,
	normalizeChatMessages,
	normalizeChatSessions,
	serializeSessions,
	touchSession,
} from './chatSessions';
import { embedTexts } from './embeddings';
import { normalizeBaseUrl } from './ai';

const SECRET_STORAGE_ID = 'ai-notes-assistant-api-key';

const SETTING_KEYS: Array<keyof AiNotesSettings> = [
	'baseUrl',
	'provider',
	'localOnly',
	'apiKeySecret',
	'model',
	'temperature',
	'sendTemperature',
	'maxTokens',
	'streaming',
	'timeoutSec',
	'contextChars',
	'linkDepth',
	'saveChatHistory',
	'semanticSearch',
	'embeddingsModel',
	'chatExportFolder',
	'language',
	'addHeading',
	'headingTemplate',
];

interface RawData extends Partial<AiNotesSettings> {
	/** Устаревшее поле: ключ лежал открытым текстом в data.json. */
	apiKey?: unknown;
	/** Устаревшее поле: одна история чата до появления сессий. */
	chatHistory?: unknown;
	chatSessions?: unknown;
	activeChatSessionId?: unknown;
}

export default class AiNotesPlugin extends Plugin {
	settings: AiNotesSettings = { ...DEFAULT_SETTINGS };
	chatSessions: ChatSession[] = [];
	activeChatSessionId = '';
	readonly index = new VaultIndex();
	private lastMarkdownView: MarkdownView | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		this.applyLocale();

		this.registerView(VIEW_TYPE_AI_CHAT, (leaf) => new AiChatView(leaf, this));
		this.registerEditorSuggest(new InlineProfileSuggest(this.app, this));

		this.addRibbonIcon('sparkles', t('ribbon.addNotes'), () => {
			this.openBuilderFromActiveNote();
		});
		this.addRibbonIcon('message-square', t('ribbon.chat'), () => {
			void this.activateChatView();
		});

		this.addCommand({
			id: 'open-notes-builder',
			name: t('cmd.openBuilder'),
			callback: () => this.openBuilderFromActiveNote(),
		});
		this.addCommand({
			id: 'process-selection',
			name: t('cmd.processSelection'),
			editorCallback: (editor) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				const selection = editor.getSelection();
				const sourceNote = selection.trim() && view?.file ? view.file.path.replace(/\.md$/i, '') : '';
				this.openProcessModal(selection, sourceNote);
			},
		});
		this.addCommand({
			id: 'open-chat',
			name: t('cmd.openChat'),
			callback: () => {
				void this.activateChatView();
			},
		});
		this.addCommand({
			id: 'period-review',
			name: t('cmd.periodReview'),
			callback: () => {
				new PeriodReviewModal(this.app, this).open();
			},
		});
		this.addCommand({
			id: 'route-inbox',
			name: t('cmd.routeInbox'),
			callback: () => {
				new RouteModal(this.app, this).open();
			},
		});
		this.addCommand({
			id: 'audit-note',
			name: t('cmd.auditNote'),
			callback: () => this.openAuditModal(),
		});
		this.addCommand({
			id: 'run-inline-command',
			name: t('cmd.runInline'),
			editorCallback: (editor: Editor) => {
				const view = this.app.workspace.getActiveViewOfType(MarkdownView);
				const file = view?.file ?? this.getMarkdownViewForContext()?.file ?? this.app.workspace.getActiveFile() ?? null;
				void this.runInlineCommand(editor, file);
			},
		});

		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu, editor) => {
				const inline = extractInlineCommand(editor);
				if (inline) {
					const view = this.getMarkdownViewForContext();
					menu.addItem((item) =>
						item
							.setTitle(t('menu.runInline', { alias: inline.alias }))
							.setIcon('play')
							.onClick(() => {
								void this.runInlineCommand(editor, view?.file ?? null);
							}),
					);
				}
				const selection = editor.getSelection();
				if (!selection || !selection.trim()) return;
				menu.addItem((item) =>
					item
						.setTitle(t('menu.processSelection'))
						.setIcon('sparkles')
						.onClick(() => {
							const view = this.app.workspace.getActiveViewOfType(MarkdownView);
							const sourceNote = view?.file ? view.file.path.replace(/\.md$/i, '') : '';
							this.openProcessModal(selection, sourceNote);
						}),
				);
				menu.addItem((item) =>
					item
						.setTitle(t('menu.chatSelection'))
						.setIcon('message-square')
						.onClick(() => {
							void this.activateChatView('selection');
						}),
				);
				menu.addItem((item) =>
					item
						.setTitle(t('menu.auditNote'))
						.setIcon('file-search')
						.onClick(() => this.openAuditModal()),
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

	openProcessModal(initialText = '', sourceNote = ''): void {
		new ProcessModal(this.app, this, { text: initialText, sourceNote }).open();
	}

	private openBuilderFromActiveNote(): void {
		const view = this.getMarkdownViewForContext();
		const selection = view?.editor.getSelection() ?? '';
		const sourceNote = selection.trim() && view?.file ? view.file.path.replace(/\.md$/i, '') : '';
		this.openProcessModal(selection, sourceNote);
	}

	openAuditModal(file?: TFile | null): void {
		const target =
			file instanceof TFile
				? file
				: this.getMarkdownViewForContext()?.file ?? this.app.workspace.getActiveFile() ?? null;
		if (!(target instanceof TFile) || target.extension !== 'md') {
			new Notice(t('audit.error.noNote'));
			return;
		}
		new AuditModal(this.app, this, target).open();
	}

	/** Конфиг API для профиля @-команд: базовые параметры запроса + адрес/модель/ключ профиля. */
	getProfileAiConfig(profile: ModelProfile): AiConfig {
		const base = this.getAiConfig();
		return {
			...base,
			baseUrl: profile.baseUrl.trim(),
			model: profile.model.trim(),
			provider: profile.provider,
			apiKey: this.getApiKeyById(profile.apiKeySecret),
		};
	}

	/** Выполняет @-команду из текущей строки заметки (или выделения). */
	async runInlineCommand(editor: Editor, file: TFile | null): Promise<void> {
		const parsed = extractInlineCommand(editor);
		if (!parsed) {
			new Notice(t('inline.error.empty'));
			return;
		}
		const profile = findProfileByAlias(this.settings.profiles, parsed.alias);
		if (!profile) {
			const aliases = this.settings.profiles.map((p) => `@${p.alias}`).join(', ');
			new Notice(t('inline.error.noProfile', { alias: parsed.alias, aliases: aliases || '—' }), 8000);
			return;
		}
		const targetFile = file ?? this.getMarkdownViewForContext()?.file ?? this.app.workspace.getActiveFile();
		if (!(targetFile instanceof TFile) || targetFile.extension !== 'md') {
			new Notice(t('inline.error.noNote'));
			return;
		}
		let context = parsed.context;
		if (this.settings.linkDepth > 0) {
			try {
				const related = await collectRelatedNotes(
					this.app,
					[{ path: targetFile.path, basename: targetFile.basename }],
					this.settings.linkDepth,
					6,
				);
				if (related.length > 0) {
					const maxChars = Math.max(4000, this.settings.contextChars);
					const perNote = Math.max(300, Math.floor(maxChars / (related.length + 1)));
					const blocks = [context];
					for (const note of related) {
						blocks.push(
							`${t('retrieval.relatedNoteHeader', { name: note.title, path: note.path, depth: note.depth })}\n\n${truncateText(note.content.trim() || '—', perNote)}`,
						);
					}
					context = truncateText(
						blocks.filter((b) => b && b.trim()).join('\n\n---\n\n'),
						maxChars,
					);
				}
			} catch {
				// Связанные заметки опциональны: при ошибке используем исходный контекст.
			}
		}
		new InlineRunModal(this.app, this, {
			alias: profile.alias,
			profile,
			instruction: parsed.instruction,
			context,
			noteName: targetFile.basename,
			notePath: targetFile.path,
			line: parsed.line,
			lineText: parsed.lineText,
		}).open();
	}

	/**
	 * Применяет результат @-команды: заменяет строку команды (mode='replace') или вставляет блок под ней.
	 * Активную заметку правит через Editor API (Undo), остальные — через Vault.process.
	 */
	async applyInlineResult(
		filePath: string,
		lineHint: number,
		lineText: string,
		content: string,
		mode: 'replace' | 'below',
	): Promise<void> {
		const fresh = this.app.vault.getAbstractFileByPath(filePath);
		if (!(fresh instanceof TFile)) throw new Error(t('modal.error.noteGone', { path: filePath }));
		const applyTo = (current: string): string => {
			const next = replaceInlineLine(current, lineHint, lineText, content, mode);
			if (next === null) throw new Error(t('inline.error.lineGone'));
			return next;
		};
		const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (
			activeView &&
			activeView.file?.path === fresh.path &&
			activeView.editor &&
			typeof activeView.editor.getValue === 'function' &&
			typeof activeView.editor.offsetToPos === 'function' &&
			typeof activeView.editor.replaceRange === 'function'
		) {
			const editor = activeView.editor;
			const current = editor.getValue();
			const next = applyTo(current);
			let start = 0;
			const minLen = Math.min(current.length, next.length);
			while (start < minLen && current[start] === next[start]) start++;
			let endOld = current.length;
			let endNew = next.length;
			while (endOld > start && endNew > start && current[endOld - 1] === next[endNew - 1]) {
				endOld--;
				endNew--;
			}
			editor.replaceRange(next.slice(start, endNew), editor.offsetToPos(start), editor.offsetToPos(endOld));
			return;
		}
		const current = await this.app.vault.cachedRead(fresh);
		const next = applyTo(current);
		await this.app.vault.process(fresh, () => next);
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

	// ---------- Сессии чата ----------

	private ensureSessionState(): ChatSession {
		if (this.chatSessions.length === 0) {
			this.chatSessions = [createChatSession()];
		}
		let session = this.chatSessions.find((s) => s.id === this.activeChatSessionId);
		if (!session) {
			session = this.chatSessions[0];
			this.activeChatSessionId = session.id;
		}
		return session;
	}

	get activeSession(): ChatSession {
		return this.ensureSessionState();
	}

	/** Совместимость с ранними сборками/скриптами: история = сообщения активной сессии. */
	get chatHistory(): ChatMessage[] {
		return this.activeSession.messages;
	}

	set chatHistory(messages: ChatMessage[]) {
		const session = this.activeSession;
		session.messages = Array.isArray(messages) ? messages : [];
		session.title = '';
		touchSession(session);
	}

	appendChatMessage(msg: ChatMessage): void {
		appendSessionMessage(this.activeSession, msg);
	}

	async createNewChatSession(): Promise<ChatSession> {
		const session = createChatSession();
		this.chatSessions.unshift(session);
		if (this.chatSessions.length > MAX_CHAT_SESSIONS) {
			this.chatSessions.splice(MAX_CHAT_SESSIONS);
		}
		this.activeChatSessionId = session.id;
		await this.persistChatHistory();
		return session;
	}

	async selectChatSession(id: string): Promise<void> {
		if (!this.chatSessions.some((s) => s.id === id)) return;
		this.activeChatSessionId = id;
		await this.saveSettings();
	}

	async deleteChatSession(id: string): Promise<void> {
		this.chatSessions = this.chatSessions.filter((s) => s.id !== id);
		this.ensureSessionState();
		await this.persistChatHistory();
	}

	async persistChatHistory(): Promise<void> {
		this.ensureSessionState();
		await this.saveSettings();
	}

	/** Экспортирует активный диалог в новую заметку (папка из настроек). */
	async exportActiveChat(): Promise<TFile | null> {
		const session = this.activeSession;
		if (!session.messages.some((m) => !m.error && m.content.trim())) return null;
		const markdown = exportSessionMarkdown(session);
		const baseName = chatExportFileName(session);
		const folderRaw = (this.settings.chatExportFolder ?? '').trim().replace(/\\/g, '/');
		const parts = folderRaw
			.split('/')
			.map((p) => p.trim())
			.filter((p) => p.length > 0 && p !== '.' && p !== '..' && !p.startsWith('.'));
		const folder = parts.join('/');
		if (folder) await this.ensureFolder(folder);
		let path = normalizePath(folder ? `${folder}/${baseName}.md` : `${baseName}.md`);
		let counter = 2;
		while (this.app.vault.getAbstractFileByPath(path)) {
			path = normalizePath(folder ? `${folder}/${baseName} ${counter}.md` : `${baseName} ${counter}.md`);
			counter++;
		}
		const file = await this.app.vault.create(path, markdown);
		try {
			const leaf = this.app.workspace.getLeaf(false);
			await leaf.openFile(file);
		} catch {
			// заметка уже создана; ошибка открытия не критична
		}
		return file;
	}

	private async ensureFolder(folderPath: string): Promise<void> {
		const parts = folderPath.split('/').map((p) => p.trim()).filter(Boolean);
		let current = '';
		for (const part of parts) {
			current = current ? `${current}/${part}` : part;
			if (!this.app.vault.getAbstractFileByPath(current)) {
				try {
					await this.app.vault.createFolder(current);
				} catch (e) {
					if (!this.app.vault.getAbstractFileByPath(current)) throw e;
				}
			}
		}
	}

	// ---------- API / секреты / эмбеддинги ----------

	/** Ключ API хранится в SecretStorage Obsidian; settings хранят только имя секрета. */
	getApiKey(): string {
		const id = (this.settings.apiKeySecret ?? '').trim();
		if (!id) return '';
		return this.getApiKeyById(id);
	}

	private getApiKeyById(id: string): string {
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
			provider: this.settings.provider,
			localOnly: this.settings.localOnly,
		};
	}

	/** Функция эмбеддингов для семантического ре-ранжирования (или undefined). */
	getEmbedder(): Embedder | undefined {
		if (!this.settings.semanticSearch) return undefined;
		if (this.settings.provider === 'gigachat') return undefined;
		const model = (this.settings.embeddingsModel ?? '').trim();
		const baseUrl = normalizeBaseUrl(this.settings.baseUrl);
		if (!model || !baseUrl) return undefined;
		const apiKey = this.getApiKey();
		const timeoutSec = Math.min(60, Math.max(5, this.settings.timeoutSec || 30));
		const localOnly = this.settings.localOnly;
		return (texts: string[]) => embedTexts({ baseUrl, apiKey, model, timeoutSec, localOnly }, texts);
	}

	getEmbeddingCacheKey(): string {
		return `${normalizeBaseUrl(this.settings.baseUrl)}|${(this.settings.embeddingsModel ?? '').trim()}`;
	}

	// ---------- Заметки ----------

	/** Создаёт заметку по имени (можно с папками через «/»). Если уже существует — возвращает её. */
	async createNote(rawName: string): Promise<TFile> {
		const parts = sanitizeNoteParts(rawName);
		const path = normalizePath(`${parts.join('/')}.md`);
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) return existing;
		if (existing) throw new Error(t('note.error.existsFolder'));
		if (parts.length > 1) await this.ensureFolder(parts.slice(0, -1).join('/'));
		return await this.app.vault.create(path, '');
	}

	// ---------- Настройки ----------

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
		const linkDepth = Number(this.settings.linkDepth);
		this.settings.linkDepth = Number.isFinite(linkDepth)
			? Math.round(clamp(linkDepth, 0, 3))
			: DEFAULT_SETTINGS.linkDepth;
		const maxTokens = Number(this.settings.maxTokens);
		this.settings.maxTokens = Number.isFinite(maxTokens) ? Math.max(0, Math.round(maxTokens)) : 0;
		this.settings.sendTemperature = this.settings.sendTemperature !== false;
		this.settings.streaming = this.settings.streaming !== false;
		this.settings.saveChatHistory = this.settings.saveChatHistory !== false;
		this.settings.semanticSearch = this.settings.semanticSearch === true;
		this.settings.addHeading = this.settings.addHeading !== false;
		this.settings.provider = this.settings.provider === 'gigachat' ? 'gigachat' : 'openai';
		this.settings.localOnly = this.settings.localOnly === true;
		this.settings.language = this.settings.language === 'ru' || this.settings.language === 'en' ? this.settings.language : 'auto';
		this.settings.headingTemplate = typeof this.settings.headingTemplate === 'string' ? this.settings.headingTemplate : '';
		this.settings.baseUrl = typeof this.settings.baseUrl === 'string' ? this.settings.baseUrl.trim() : DEFAULT_SETTINGS.baseUrl;
		this.settings.model = typeof this.settings.model === 'string' ? this.settings.model.trim() : DEFAULT_SETTINGS.model;
		this.settings.apiKeySecret = typeof this.settings.apiKeySecret === 'string' ? this.settings.apiKeySecret.trim() : '';
		this.settings.embeddingsModel = typeof this.settings.embeddingsModel === 'string' && this.settings.embeddingsModel.trim()
			? this.settings.embeddingsModel.trim()
			: DEFAULT_SETTINGS.embeddingsModel;
		this.settings.chatExportFolder = typeof this.settings.chatExportFolder === 'string' ? this.settings.chatExportFolder.trim() : DEFAULT_SETTINGS.chatExportFolder;
		const rawProfiles = (data as { profiles?: unknown }).profiles;
		const hasProfiles = Array.isArray(rawProfiles);
		this.settings.profiles = hasProfiles ? normalizeProfiles(rawProfiles) : createDefaultProfiles();

		// Миграция старого ключа из data.json в SecretStorage.
		let needsSave = 'apiKey' in data || 'chatHistory' in data || !hasProfiles;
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
		if (legacyKey) needsSave = true;

		// Загрузка сессий (или миграция старой одиночной истории).
		let sessions: ChatSession[] = [];
		if (this.settings.saveChatHistory) {
			sessions = normalizeChatSessions(data.chatSessions);
			if (sessions.length === 0 && Array.isArray(data.chatHistory)) {
				const legacyMessages = normalizeChatMessages(data.chatHistory);
				if (legacyMessages.length > 0) {
					const legacySession = createChatSession();
					legacySession.messages = legacyMessages;
					touchSession(legacySession);
					sessions = [legacySession];
					needsSave = true;
				}
			}
		}
		if (sessions.length === 0) sessions = [createChatSession()];
		this.chatSessions = sessions;
		const savedActive = typeof data.activeChatSessionId === 'string' ? data.activeChatSessionId : '';
		this.activeChatSessionId = sessions.some((s) => s.id === savedActive) ? savedActive : sessions[0].id;

		if (needsSave) await this.saveSettings();
	}

	async saveSettings(): Promise<void> {
		const payload: Record<string, unknown> = { ...this.settings };
		if (this.settings.saveChatHistory) {
			this.ensureSessionState();
			payload.chatSessions = serializeSessions(this.chatSessions);
			payload.activeChatSessionId = this.activeChatSessionId;
		}
		await this.saveData(payload);
	}
}
