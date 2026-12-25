import { ItemView, MarkdownRenderer, Modal, Notice, WorkspaceLeaf } from 'obsidian';
import type AiNotesPlugin from './main';
import { AiCancelledError, buildChatMessages, chatCompletion, normalizeBaseUrl } from './ai';
import { buildChatContext } from './retrieval';
import { ChatContextMode, ChatMessage } from './types';
import { errText, wikiLinkForPath } from './utils';
import { t } from './i18n';

export const VIEW_TYPE_AI_CHAT = 'ai-notes-chat';

const CONTEXT_MODES: ChatContextMode[] = ['current', 'selection', 'vault', 'none'];

class ClearChatModal extends Modal {
	private onConfirm: () => void;

	constructor(app: AiNotesPlugin['app'], onConfirm: () => void) {
		super(app);
		this.onConfirm = onConfirm;
	}

	onOpen(): void {
		this.modalEl.addClass('ai-notes-modal-container');
		this.contentEl.addClass('ai-notes-modal');
		this.contentEl.createEl('h2', { text: t('chat.clearTitle') });
		this.contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('chat.clearText') });
		const row = this.contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancel = row.createEl('button', { text: t('chat.btn.cancel') });
		cancel.onclick = () => this.close();
		const confirm = row.createEl('button', { text: t('chat.clearConfirm'), cls: 'mod-warning' });
		confirm.onclick = () => {
			this.close();
			this.onConfirm();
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
	private contextHintEl!: HTMLElement;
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
		const newBtn = header.createEl('button', { cls: 'ai-chat-new', text: t('chat.new') });
		newBtn.setAttr('aria-label', t('chat.newTitle'));
		newBtn.onclick = () => {
			if (this.busy) return;
			if (this.plugin.chatHistory.length === 0) {
				this.inputEl.focus();
				return;
			}
			new ClearChatModal(this.app, () => {
				this.plugin.chatHistory = [];
				void this.plugin.persistChatHistory();
				this.renderMessages();
				this.inputEl.focus();
			}).open();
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
		this.contextHintEl = root.createDiv({ cls: 'ai-chat-context-hint' });

		this.messagesEl = root.createDiv({ cls: 'ai-chat-messages' });

		const composer = root.createDiv({ cls: 'ai-chat-composer' });
		this.inputEl = composer.createEl('textarea', { cls: 'ai-chat-input' });
		this.inputEl.rows = 3;
		this.inputEl.placeholder = t('chat.placeholder');
		this.inputEl.addEventListener('keydown', (evt: KeyboardEvent) => {
			if (evt.key === 'Enter' && !evt.shiftKey && !evt.isComposing) {
				evt.preventDefault();
				void this.send();
			}
		});
		this.sendBtn = composer.createEl('button', { cls: 'mod-cta ai-chat-send', text: t('chat.send') });
		this.sendBtn.onclick = () => {
			if (this.busy) this.stop();
			else void this.send();
		};

		this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.updateContextHintSoon()));
		this.registerEvent(this.app.workspace.on('editor-change', () => this.updateContextHintSoon()));
		this.registerDomEvent(window, 'focus', () => this.updateContextHintSoon());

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

	private updateContextHintSoon(): void {
		if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
		this.hintTimer = window.setTimeout(() => {
			this.hintTimer = null;
			this.updateContextHint();
		}, 150);
	}

	private contextHintText(): string {
		const view = this.plugin.getMarkdownViewForContext();
		if (this.mode === 'current') {
			return view?.file ? t('chat.hint.current', { name: view.file.basename }) : t('chat.hint.noNote');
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
			return t('chat.hint.vault', { n: count });
		}
		return t('chat.hint.none');
	}

	private updateContextHint(): void {
		if (!this.contextHintEl) return;
		this.contextHintEl.setText(this.contextHintText());
	}

	private scrollToBottom(): void {
		if (!this.messagesEl) return;
		this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
	}

	private renderMessages(): void {
		if (!this.messagesEl) return;
		this.messagesEl.empty();
		const history = this.plugin.chatHistory;
		if (history.length === 0) {
			const empty = this.messagesEl.createDiv({ cls: 'ai-chat-empty' });
			empty.createDiv({ cls: 'ai-chat-empty-title', text: t('chat.emptyTitle') });
			empty.createDiv({ cls: 'ai-chat-empty-text', text: t('chat.emptyText') });
			return;
		}
		for (const msg of history) this.renderMessage(msg);
		this.scrollToBottom();
		window.setTimeout(() => this.scrollToBottom(), 60);
	}

	private renderMessage(msg: ChatMessage): void {
		const row = this.messagesEl.createDiv({
			cls: `ai-chat-msg ai-chat-msg-${msg.role}${msg.error ? ' is-error' : ''}`,
		});
		const bubble = row.createDiv({ cls: 'ai-chat-bubble' });
		if (msg.role === 'assistant' && !msg.error) {
			void MarkdownRenderer.render(this.app, msg.content, bubble, '', this);
		} else {
			bubble.setText(msg.content);
		}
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
		}
	}

	private async send(): Promise<void> {
		if (this.busy) return;
		const text = this.inputEl.value.trim();
		if (!text) return;
		if (!normalizeBaseUrl(this.plugin.settings.baseUrl)) {
			new Notice(t('chat.noApiUrl'));
			return;
		}

		this.inputEl.value = '';
		this.busy = true;
		this.setBusyUi(true);

		const userMsg: ChatMessage = { role: 'user', content: text };
		this.plugin.chatHistory.push(userMsg);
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

		try {
			const ctx = await buildChatContext(
				this.app,
				this.mode,
				text,
				this.plugin.getMarkdownViewForContext(),
				{ index: this.plugin.index, maxContextChars: this.plugin.settings.contextChars },
			);
			if (signal.aborted) throw new AiCancelledError();
			const historyBefore = this.plugin.chatHistory.slice(0, -1);
			const messages = buildChatMessages({
				history: historyBefore,
				userText: text,
				contextBlock: ctx.context,
				historyBudgetChars: 8000,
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
			this.plugin.chatHistory.push({ role: 'assistant', content: finalText, sources: ctx.sources });
			void this.plugin.persistChatHistory().catch(() => undefined);
		} catch (e) {
			typingEl.remove();
			if (e instanceof AiCancelledError || signal.aborted) {
				if (streamed.trim()) {
					this.plugin.chatHistory.push({
						role: 'assistant',
						content: `${streamed.trim()}\n\n… (${t('chat.stopped').toLowerCase()})`,
						sources: [],
					});
					void this.plugin.persistChatHistory().catch(() => undefined);
				} else {
					new Notice(t('chat.stopped'));
				}
			} else {
				this.plugin.chatHistory.push({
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
			this.renderMessages();
			this.inputEl.focus();
		}
	}
}
