import { App, Modal } from 'obsidian';
import type AiNotesPlugin from './main';
import { ModelProfile } from './types';
import { AiCancelledError, chatCompletion, normalizeBaseUrl } from './ai';
import { buildInlineMessages } from './inline';
import { ResultModal } from './modals';
import { errText, formatDate } from './utils';
import { t } from './i18n';

export interface InlineRunData {
	alias: string;
	profile: ModelProfile;
	instruction: string;
	context: string;
	noteName: string;
	notePath: string;
	line: number;
	lineText: string;
}

export class InlineRunModal extends Modal {
	private plugin: AiNotesPlugin;
	private data: InlineRunData;
	private statusEl!: HTMLElement;
	private errorEl!: HTMLElement;
	private retryBtn!: HTMLButtonElement;
	private loading = false;
	private closed = false;
	private abortController: AbortController | null = null;

	constructor(app: App, plugin: AiNotesPlugin, data: InlineRunData) {
		super(app);
		this.plugin = plugin;
		this.data = data;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.closed = false;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('inline.runningTitle', { alias: this.data.alias }) });
		const line = `@${this.data.alias} ${this.data.instruction}`;
		contentEl.createDiv({
			cls: 'ai-notes-inline-instruction',
			text: line.length > 320 ? `${line.slice(0, 319)}…` : line,
		});
		this.statusEl = contentEl.createDiv({ cls: 'ai-notes-inline-status' });
		this.errorEl = contentEl.createDiv({ cls: 'ai-notes-error' });
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		this.retryBtn = btnRow.createEl('button', {
			cls: 'ai-notes-inline-retry is-hidden',
			text: t('inline.retry'),
		});
		this.retryBtn.onclick = () => {
			void this.execute();
		};
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		void this.execute();
	}

	private setStatus(text: string): void {
		if (this.statusEl) this.statusEl.setText(text);
	}

	private showError(message: string): void {
		if (this.errorEl) this.errorEl.setText(message);
	}

	private async execute(): Promise<void> {
		if (this.loading || this.closed) return;
		const profile = this.data.profile;
		if (!normalizeBaseUrl(profile.baseUrl)) {
			this.showError(t('ai.error.noBaseUrl'));
			this.setStatus(t('inline.failed'));
			this.retryBtn.removeClass('is-hidden');
			return;
		}
		this.loading = true;
		this.retryBtn.addClass('is-hidden');
		this.showError('');
		this.setStatus(t('inline.status', { model: profile.model || '—' }));
		const controller = new AbortController();
		this.abortController = controller;
		try {
			const messages = buildInlineMessages({
				alias: this.data.alias,
				instruction: this.data.instruction,
				context: this.data.context,
				noteName: this.data.noteName,
				notePath: this.data.notePath,
				today: formatDate(new Date()),
				maxChars: Math.max(4000, this.plugin.settings.contextChars),
			});
			const result = await chatCompletion(this.plugin.getProfileAiConfig(profile), messages, {
				signal: controller.signal,
			});
			if (this.closed) return;
			if (!result.trim()) throw new Error(t('modal.error.emptyResult'));
			this.close();
			new ResultModal(this.app, this.plugin, {
				content: result.trim(),
				formatId: 'inline',
				source: this.data.context,
				instruction: this.data.instruction,
				messages,
				hideBack: true,
				inline: {
					filePath: this.data.notePath,
					line: this.data.line,
					lineText: this.data.lineText,
					alias: this.data.alias,
				},
			}).open();
		} catch (e) {
			if (this.closed || e instanceof AiCancelledError || controller.signal.aborted) return;
			this.showError(errText(e));
			this.setStatus(t('inline.failed'));
			this.retryBtn.removeClass('is-hidden');
		} finally {
			if (this.abortController === controller) this.abortController = null;
			this.loading = false;
		}
	}

	onClose(): void {
		this.closed = true;
		this.abortController?.abort();
		this.abortController = null;
		this.contentEl.empty();
	}
}
