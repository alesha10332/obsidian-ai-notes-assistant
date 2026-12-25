import { ItemView, MarkdownRenderer, Modal, Notice, TFile, WorkspaceLeaf, setIcon } from 'obsidian';
import type AiNotesPlugin from './main';
import { AiCancelledError, buildChatMessages, chatCompletion, normalizeBaseUrl } from './ai';
import { buildChatContext } from './retrieval';
import { resolveChatScope } from './scope';
import { imageFromClipboard, readImageFile } from './image';
import { ChatContextMode, ChatMessage } from './types';
import { buildInsertBlock, errText, wikiLinkForPath } from './utils';
import { t } from './i18n';
import { NotePickerModal } from './modals';
import { insertBlockIntoNote } from './insert';
import { sortSessionsByRecent } from './chatSessions';
import { getTemplates } from './templates';

export const VIEW_TYPE_AI_CHAT = 'ai-notes-chat';

const CONTEXT_MODES: ChatContextMode[] = ['current', 'selection', 'vault', 'none'];

class ConfirmModal extends Modal {
	private titleText: string;
	private bodyText: string;
	private confirmLabel: string;
	private onConfirm: () => void | Promise<void>;

	constructor(
		app: AiNotesPlugin['app'],
		titleText: string,
		bodyText: string,
		confirmLabel: string,
		onConfirm: () => void | Promise<void>,
	) {
		super(app);
		this.titleText = titleText;
		this.bodyText = bodyText;
		this.confirmLabel = confirmLabel;
		this.onConfirm = onConfirm;
	}

	onOpen(): void {
		this.modalEl.addClass('ai-notes-modal-container');
		this.contentEl.addClass('ai-notes-modal');
		this.contentEl.createEl('h2', { text: this.titleText });
		this.contentEl.createEl('p', { cls: 'ai-notes-hint', text: this.bodyText });
		const row = this.contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancel = row.createEl('button', { text: t('chat.btn.cancel') });
		cancel.onclick = () => this.close();
		const confirm = row.createEl('button', { text: this.confirmLabel, cls: 'mod-warning' });
		confirm.onclick = () => {
			this.close();
			void this.onConfirm();
		};
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

export class AiChatView extends ItemView {
	private plugin: AiNotesPlugin;
	private mode: ChatContextMode = 'current';
	private messagesEl!: HTMLElement;
	private inputEl!: HTMLTextAreaElement;
	private sendBtn!: HTMLButtonElement;
	private modeSelect!: HTMLSelectElement;
	private sessionSelect!: HTMLSelectElement;
	private templateSelect!: HTMLSelectElement;
	private contextHintEl!: HTMLElement;
	private scopeInput!: HTMLInputElement;
	private localBadge!: HTMLElement;
	private imageInputEl: HTMLInputElement | null = null;
	private imagePreviewEl!: HTMLElement;
	private pendingImage: string | null = null;
	private busy = false;
	private hintTimer: number | null = null;
	private abortController: AbortController | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: AiNotesPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_AI_CHAT;
	}

	getDisplayText(): string {
		return t('chat.title');
	}

	getIcon(): string {
		return 'message-square';
	}

	async onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass('ai-chat');

		const header = root.createDiv({ cls: 'ai-chat-header' });
		header.createDiv({ cls: 'ai-chat-title', text: t('chat.title') });
		const actions = header.createDiv({ cls: 'ai-chat-header-actions' });
		const makeIconButton = (icon: string, cls: string, label: string): HTMLButtonElement => {
			const btn = actions.createEl('button', { cls: `ai-chat-icon-btn ${cls}` });
			btn.setAttr('aria-label', label);
			btn.setAttr('title', label);
			setIcon(btn, icon);
			return btn;
		};
		const newBtn = makeIconButton('plus', 'ai-chat-new', t('chat.newSessionTitle'));
		newBtn.onclick = () => {
			void this.createNewSession();
		};
		const exportBtn = makeIconButton('download', 'ai-chat-export', t('chat.exportTitle'));
		exportBtn.onclick = () => {
			void this.exportChat();
		};
		const deleteBtn = makeIconButton('trash-2', 'ai-chat-delete', t('chat.deleteBtnTitle'));
		deleteBtn.onclick = () => this.confirmDeleteSession();

		this.sessionSelect = root.createEl('select', { cls: 'ai-chat-session-select' });
		this.sessionSelect.setAttr('aria-label', t('chat.title'));
		this.sessionSelect.onchange = () => {
			void this.onSessionChange();
		};

		const ctxRow = root.createDiv({ cls: 'ai-chat-context-row' });
		ctxRow.createEl('label', { cls: 'ai-chat-context-label', text: t('chat.contextLabel') });
		this.modeSelect = ctxRow.createEl('select', { cls: 'ai-chat-context-select' });
		for (const value of CONTEXT_MODES) {
			const opt = this.modeSelect.createEl('option', { text: t(`chat.ctx.${value}`) });
			opt.value = value;
		}
		this.modeSelect.value = this.mode;
		this.modeSelect.onchange = () => {
			this.mode = this.modeSelect.value as ChatContextMode;
			this.updateContextHint();
		};
		this.scopeInput = root.createEl('input', {
			cls: 'ai-chat-scope',
			attr: {
				type: 'text',
				placeholder: t('chat.scopePlaceholder'),
				'aria-label': t('chat.scopeAria'),
			},
		});
		this.scopeInput.type = 'text';
		this.scopeInput.addEventListener('input', () => this.updateContextHintSoon());
		this.contextHintEl = root.createDiv({ cls: 'ai-chat-context-hint' });
		this.localBadge = root.createDiv({ cls: 'ai-chat-local-badge', text: t('chat.localBadge') });

		this.messagesEl = root.createDiv({ cls: 'ai-chat-messages' });

		const composer = root.createDiv({ cls: 'ai-chat-composer' });
		const composerTools = composer.createDiv({ cls: 'ai-chat-composer-tools' });
		this.templateSelect = composerTools.createEl('select', { cls: 'ai-chat-template-select' });
		const placeholderOpt = this.templateSelect.createEl('option', { text: t('chat.template.placeholder') });
		placeholderOpt.value = '';
		for (const tpl of getTemplates()) {
			const opt = this.templateSelect.createEl('option', { text: tpl.label });
			opt.value = tpl.id;
		}
		this.templateSelect.onchange = () => {
			const tpl = getTemplates().find((x) => x.id === this.templateSelect.value);
			if (tpl) {
				this.inputEl.value = tpl.instruction;
				this.inputEl.focus();
			}
			this.templateSelect.value = '';
		};
		const attachBtn = composerTools.createEl('button', {
			cls: 'ai-chat-image-attach',
			attr: { type: 'button', title: t('chat.imageAttach'), 'aria-label': t('chat.imageAttach') },
		});
		setIcon(attachBtn, 'image');
		attachBtn.onclick = () => this.imageInputEl?.click();
		this.imageInputEl = composerTools.createEl('input', {
			cls: 'ai-chat-image-input',
			attr: { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' },
		});
		this.imageInputEl.type = 'file';
		this.imageInputEl.onchange = () => {
			const file = this.imageInputEl?.files?.[0];
			if (file) void this.applyChatImageFile(file);
			if (this.imageInputEl) this.imageInputEl.value = '';
		};
		this.imagePreviewEl = composer.createDiv({ cls: 'ai-chat-image-preview' });
		this.inputEl = composer.createEl('textarea', { cls: 'ai-chat-input' });
		this.inputEl.rows = 3;
		this.inputEl.placeholder = t('chat.placeholder');
		this.inputEl.addEventListener('keydown', (evt: KeyboardEvent) => {
			if (evt.key === 'Enter' && !evt.shiftKey && !evt.isComposing) {
				evt.preventDefault();
				void this.send();
			}
		});
		this.inputEl.addEventListener('paste', (evt: ClipboardEvent) => {
			const file = imageFromClipboard(evt.clipboardData);
			if (!file) return;
			evt.preventDefault();
			void this.applyChatImageFile(file);
		});
		this.sendBtn = composer.createEl('button', { cls: 'mod-cta ai-chat-send', text: t('chat.send') });
		this.sendBtn.onclick = () => {
			if (this.busy) this.stop();
			else void this.send();
		};

		this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.updateContextHintSoon()));
		this.registerEvent(this.app.workspace.on('editor-change', () => this.updateContextHintSoon()));
		this.registerDomEvent(window, 'focus', () => this.updateContextHintSoon());

		this.renderSessionSelect();
		this.renderMessages();
		this.updateContextHint();
		this.inputEl.focus();
	}

	async onClose(): Promise<void> {
		this.abortController?.abort();
		this.abortController = null;
		this.busy = false;
		if (this.hintTimer !== null) {
			window.clearTimeout(this.hintTimer);
			this.hintTimer = null;
		}
		this.contentEl.empty();
	}

	setMode(mode: ChatContextMode): void {
		this.mode = mode;
		if (this.modeSelect) this.modeSelect.value = mode;
		this.updateContextHint();
	}

	focusInput(): void {
		this.inputEl?.focus();
	}

	private stop(): void {
		if (!this.abortController) return;
		this.abortController.abort();
	}

	private setBusyUi(busy: boolean): void {
		if (!this.sendBtn) return;
		this.sendBtn.setText(busy ? t('chat.stop') : t('chat.send'));
		this.sendBtn.toggleClass('mod-warning', busy);
		this.sendBtn.toggleClass('mod-cta', !busy);
	}

	private renderSessionSelect(): void {
		if (!this.sessionSelect) return;
		const sessions = sortSessionsByRecent(this.plugin.chatSessions);
		this.sessionSelect.empty();
		for (const session of sessions) {
			const opt = this.sessionSelect.createEl('option', {
				text: session.title.trim() || t('chat.untitled'),
			});
			opt.value = session.id;
		}
		this.sessionSelect.value = this.plugin.activeSession.id;
	}

	private async createNewSession(): Promise<void> {
		if (this.busy) return;
		if (this.plugin.activeSession.messages.length === 0) {
			this.inputEl.focus();
			return;
		}
		await this.plugin.createNewChatSession();
		this.renderSessionSelect();
		this.renderMessages();
		this.updateContextHint();
		this.inputEl.focus();
	}

	private async onSessionChange(): Promise<void> {
		if (this.busy) {
			this.renderSessionSelect();
			return;
		}
		await this.plugin.selectChatSession(this.sessionSelect.value);
		this.renderMessages();
		this.updateContextHint();
		this.inputEl.focus();
	}

	private confirmDeleteSession(): void {
		if (this.busy) return;
		const sessionId = this.plugin.activeSession.id;
		new ConfirmModal(this.app, t('chat.deleteTitle'), t('chat.deleteText'), t('chat.deleteConfirm'), async () => {
			await this.plugin.deleteChatSession(sessionId);
			this.renderSessionSelect();
			this.renderMessages();
			this.updateContextHint();
			this.inputEl.focus();
		}).open();
	}

	private async exportChat(): Promise<void> {
		const session = this.plugin.activeSession;
		if (!session.messages.some((m) => !m.error && m.content.trim())) {
			new Notice(t('chat.exportEmpty'));
			return;
		}
		try {
			const file = await this.plugin.exportActiveChat();
			if (file) new Notice(t('chat.exported', { name: file.path }));
		} catch (e) {
			new Notice(t('chat.exportFailed', { err: errText(e) }));
		}
	}

	private async insertAnswer(file: TFile, content: string): Promise<void> {
		try {
			const block = buildInsertBlock(content, 'custom', this.plugin.settings);
			await insertBlockIntoNote(this.app, file, block);
			new Notice(t('chat.inserted', { name: file.basename }));
		} catch (e) {
			new Notice(t('modal.notice.insertFailed', { err: errText(e) }));
		}
	}

	private regenerateLast(): void {
		if (this.busy) return;
		const messages = this.plugin.activeSession.messages;
		let idx = -1;
		for (let i = messages.length - 1; i >= 0; i--) {
			if (messages[i].role === 'user') {
				idx = i;
				break;
			}
		}
		if (idx < 0) return;
		const text = messages[idx].content;
		messages.splice(idx);
		this.inputEl.value = text;
		void this.send();
	}

	private async applyChatImageFile(file: File): Promise<void> {
		try {
			const dataUrl = await readImageFile(file);
			this.pendingImage = dataUrl;
			this.renderChatImagePreview();
		} catch (e) {
			new Notice(errText(e));
		}
	}

	private renderChatImagePreview(): void {
		if (!this.imagePreviewEl) return;
		this.imagePreviewEl.empty();
		if (!this.pendingImage) return;
		this.imagePreviewEl.addClass('is-active');
		const img = this.imagePreviewEl.createEl('img', { cls: 'ai-chat-image-thumb' });
		img.src = this.pendingImage;
		img.alt = t('modal.image.alt');
		const removeBtn = this.imagePreviewEl.createEl('button', {
			cls: 'ai-chat-image-remove',
			text: t('chat.imageRemove'),
			attr: { type: 'button' },
		});
		removeBtn.onclick = () => this.clearPendingImage();
	}

	private clearPendingImage(): void {
		this.pendingImage = null;
		this.renderChatImagePreview();
	}

	private updateContextHintSoon(): void {
		if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
		this.hintTimer = window.setTimeout(() => {
			this.hintTimer = null;
			this.updateContextHint();
		}, 150);
	}

	private contextHintText(): string {
		const view = this.plugin.getMarkdownViewForContext();
		const depth = this.plugin.settings.linkDepth;
		const relatedSuffix = depth > 0 ? t('chat.hint.related', { depth }) : '';
		if (this.mode === 'current') {
			const base = view?.file ? t('chat.hint.current', { name: view.file.basename }) : t('chat.hint.noNote');
			return view?.file ? base + relatedSuffix : base;
		}
		if (this.mode === 'selection') {
			const len = view?.editor.getSelection()?.trim().length ?? 0;
			if (len > 0) {
				const suffix = view?.file ? t('chat.hint.selectionIn', { name: view.file.basename }) : '';
				return t('chat.hint.selection', { n: len }) + suffix;
			}
			return t('chat.hint.selectionEmpty');
		}
		if (this.mode === 'vault') {
			const count = this.app.vault.getMarkdownFiles().length;
			const semantic = this.plugin.settings.semanticSearch && this.plugin.settings.embeddingsModel.trim();
			const scope = this.scopeInput?.value.trim() ?? '';
			if (scope) {
				return (
					t(semantic ? 'chat.hint.vaultScopedSemantic' : 'chat.hint.vaultScoped', {
						n: count,
						scope,
					}) + relatedSuffix
				);
			}
			if (semantic) {
				return t('chat.hint.vaultSemantic', { n: count }) + relatedSuffix;
			}
			return t('chat.hint.vault', { n: count }) + relatedSuffix;
		}
		return t('chat.hint.none');
	}

	private updateContextHint(): void {
		if (!this.contextHintEl) return;
		this.contextHintEl.setText(this.contextHintText());
		if (this.scopeInput) this.scopeInput.toggleClass('is-hidden', this.mode !== 'vault');
		if (this.localBadge) this.localBadge.toggleClass('is-hidden', !this.plugin.settings.localOnly);
	}

	private scrollToBottom(): void {
		if (!this.messagesEl) return;
		this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
	}

	private renderMessages(): void {
		if (!this.messagesEl) return;
		this.messagesEl.empty();
		const messages = this.plugin.activeSession.messages;
		if (messages.length === 0) {
			const empty = this.messagesEl.createDiv({ cls: 'ai-chat-empty' });
			empty.createDiv({ cls: 'ai-chat-empty-title', text: t('chat.emptyTitle') });
			empty.createDiv({ cls: 'ai-chat-empty-text', text: t('chat.emptyText') });
			return;
		}
		messages.forEach((msg, index) => this.renderMessage(msg, index, messages.length));
		this.scrollToBottom();
		window.setTimeout(() => this.scrollToBottom(), 60);
	}

	private renderMessage(msg: ChatMessage, index: number, total: number): void {
		const row = this.messagesEl.createDiv({
			cls: `ai-chat-msg ai-chat-msg-${msg.role}${msg.error ? ' is-error' : ''}`,
		});
		const bubble = row.createDiv({ cls: 'ai-chat-bubble' });
		if (msg.role === 'assistant' && !msg.error) {
			void MarkdownRenderer.render(this.app, msg.content, bubble, '', this);
		} else {
			bubble.setText(msg.content);
		}
		const isLast = index === total - 1;
		if (msg.role === 'assistant' && !msg.error) {
			const footer = row.createDiv({ cls: 'ai-chat-actions' });
			if (msg.sources && msg.sources.length > 0) {
				const sourcesEl = footer.createDiv({ cls: 'ai-chat-sources' });
				const links = msg.sources.map((p) => wikiLinkForPath(p)).join(', ');
				void MarkdownRenderer.render(this.app, t('chat.sourcesPrefix') + links, sourcesEl, '', this);
			}
			const copyBtn = footer.createEl('button', { cls: 'ai-chat-copy', text: t('chat.copy') });
			copyBtn.onclick = () => {
				void navigator.clipboard
					?.writeText(msg.content)
					.then(() => new Notice(t('chat.copied')))
					.catch(() => {
						// ignore clipboard errors
					});
			};
			const insertBtn = footer.createEl('button', { cls: 'ai-chat-insert', text: t('chat.insertBtn') });
			insertBtn.setAttr('title', t('chat.insertBtnTitle'));
			insertBtn.onclick = () => {
				new NotePickerModal(this.app, this.plugin, (file) => {
					void this.insertAnswer(file, msg.content);
				}).open();
			};
			if (isLast) {
				const regenBtn = footer.createEl('button', { cls: 'ai-chat-regenerate', text: t('chat.regenerate') });
				regenBtn.setAttr('title', t('chat.regenerateTitle'));
				regenBtn.onclick = () => this.regenerateLast();
			}
		} else if (msg.error && isLast) {
			const footer = row.createDiv({ cls: 'ai-chat-actions' });
			const regenBtn = footer.createEl('button', { cls: 'ai-chat-regenerate', text: t('chat.regenerate') });
			regenBtn.setAttr('title', t('chat.regenerateTitle'));
			regenBtn.onclick = () => this.regenerateLast();
		}
	}

	private async send(): Promise<void> {
		if (this.busy) return;
		const typed = this.inputEl.value.trim();
		const imageForRequest = this.pendingImage;
		if (!typed && !imageForRequest) return;
		const text = typed || t('chat.imageOnlyPrompt');
		if (!normalizeBaseUrl(this.plugin.settings.baseUrl)) {
			new Notice(t('chat.noApiUrl'));
			return;
		}

		this.inputEl.value = '';
		this.clearPendingImage();
		this.busy = true;
		this.setBusyUi(true);

		const session = this.plugin.activeSession;
		const userMsg: ChatMessage = {
			role: 'user',
			content: imageForRequest ? `${text}\n\n[${t('chat.imageLabel')}]` : text,
		};
		this.plugin.appendChatMessage(userMsg);
		this.renderSessionSelect();
		this.renderMessages();
		void this.plugin.persistChatHistory().catch(() => undefined);

		const typingEl = this.messagesEl.createDiv({ cls: 'ai-chat-msg ai-chat-msg-assistant ai-chat-typing' });
		const typingBubble = typingEl.createDiv({
			cls: 'ai-chat-bubble',
			text: this.mode === 'vault' ? t('chat.searching') : t('chat.thinking'),
		});
		this.scrollToBottom();

		const controller = new AbortController();
		this.abortController = controller;
		const signal = controller.signal;
		let streamed = '';
		let streamStarted = false;
		let sources: string[] = [];

		try {
			const scopeRaw = this.mode === 'vault' ? (this.scopeInput?.value.trim() ?? '') : '';
			let scopeFilter: ((filePath: string) => boolean) | undefined;
			if (scopeRaw) {
				try {
					const resolved = await resolveChatScope(this.app, scopeRaw);
					scopeFilter = resolved.filter;
				} catch {
					scopeFilter = undefined;
				}
			}
			const embedder = this.plugin.getEmbedder();
			const relatedDepth = this.plugin.settings.linkDepth;
			const ctx = await buildChatContext(
				this.app,
				this.mode,
				text,
				this.plugin.getMarkdownViewForContext(),
				{
					index: this.plugin.index,
					maxContextChars: this.plugin.settings.contextChars,
					embedder,
					embeddingCacheKey: embedder ? this.plugin.getEmbeddingCacheKey() : undefined,
					filter: scopeFilter,
					relatedDepth,
					relatedMaxNotes: 6,
				},
			);
			sources = ctx.sources;
			if (signal.aborted) throw new AiCancelledError();
			const historyBefore = session.messages.slice(0, -1);
			const messages = buildChatMessages({
				history: historyBefore,
				userText: text,
				contextBlock: ctx.context,
				historyBudgetChars: 8000,
				imageDataUrl: imageForRequest ?? undefined,
			});
			const answer = await chatCompletion(this.plugin.getAiConfig(), messages, {
				signal,
				onDelta: (_delta, full) => {
					streamed = full;
					if (!streamStarted) {
						streamStarted = true;
						typingEl.removeClass('ai-chat-typing');
						typingBubble.addClass('ai-chat-stream-text');
					}
					typingBubble.setText(full);
					this.scrollToBottom();
				},
			});
			const finalText = (answer || streamed).trim();
			if (!finalText) throw new Error(t('ai.error.emptyResponse'));
			typingEl.remove();
			this.plugin.appendChatMessage({ role: 'assistant', content: finalText, sources });
			void this.plugin.persistChatHistory().catch(() => undefined);
		} catch (e) {
			typingEl.remove();
			if (e instanceof AiCancelledError || signal.aborted) {
				if (streamed.trim()) {
					this.plugin.appendChatMessage({
						role: 'assistant',
						content: `${streamed.trim()}\n\n… (${t('chat.stopped').toLowerCase()})`,
						sources,
					});
					void this.plugin.persistChatHistory().catch(() => undefined);
				} else {
					new Notice(t('chat.stopped'));
				}
			} else {
				this.plugin.appendChatMessage({
					role: 'assistant',
					content: t('chat.errorPrefix', { err: errText(e) }),
					error: true,
				});
			}
		} finally {
			if (this.abortController === controller) this.abortController = null;
			this.busy = false;
			this.setBusyUi(false);
			if (typingEl.isConnected) typingEl.remove();
			this.renderSessionSelect();
			this.renderMessages();
			this.inputEl.focus();
		}
	}
}
