import { App, Modal, Setting, TFile } from 'obsidian';
import type AiNotesPlugin from './main';
import { AiCancelledError, chatCompletion, normalizeBaseUrl } from './ai';
import { ResultModal } from './modals';
import { buildAuditMessages } from './audit';
import { errText } from './utils';
import { t } from './i18n';

export class AuditModal extends Modal {
	private plugin: AiNotesPlugin;
	private file: TFile;
	private extra = '';
	private errorEl!: HTMLElement;
	private generateBtn!: HTMLButtonElement;
	private loading = false;
	private closed = false;
	private abortController: AbortController | null = null;

	constructor(app: App, plugin: AiNotesPlugin, file: TFile) {
		super(app);
		this.plugin = plugin;
		this.file = file;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.closed = false;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('audit.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('audit.hint') });
		contentEl.createDiv({
			cls: 'ai-notes-audit-note',
			text: t('audit.note', { name: this.file.basename, path: this.file.path }),
		});

		new Setting(contentEl).setName(t('audit.extraName')).addText((text) => {
			text.inputEl.addClass('ai-notes-audit-extra');
			text.setPlaceholder(t('audit.extraPlaceholder'));
			text.setValue(this.extra);
			text.onChange((value) => {
				this.extra = value;
			});
		});

		this.errorEl = contentEl.createDiv({ cls: 'ai-notes-error' });
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		this.generateBtn = btnRow.createEl('button', {
			cls: 'mod-cta ai-notes-audit-generate',
			text: t('modal.btn.generate'),
		});
		this.generateBtn.onclick = () => {
			void this.generate();
		};
	}

	private showError(message: string): void {
		if (this.errorEl) this.errorEl.setText(message);
	}

	private setLoading(loading: boolean): void {
		this.loading = loading;
		if (!this.generateBtn) return;
		this.generateBtn.disabled = loading;
		this.generateBtn.setText(loading ? t('modal.btn.generating') : t('modal.btn.generate'));
	}

	private async generate(): Promise<void> {
		if (this.loading || this.closed) return;
		if (!normalizeBaseUrl(this.plugin.settings.baseUrl)) {
			this.showError(t('ai.error.noBaseUrl'));
			return;
		}
		this.showError('');
		this.setLoading(true);
		const controller = new AbortController();
		this.abortController = controller;
		try {
			const fresh = this.app.vault.getAbstractFileByPath(this.file.path);
			if (!(fresh instanceof TFile)) {
				throw new Error(t('modal.error.noteGone', { path: this.file.path }));
			}
			const content = await this.app.vault.cachedRead(fresh);
			const vaultAny = this.app.vault as unknown as { getFiles?: () => TFile[]; getMarkdownFiles: () => TFile[] };
			const allFiles = typeof vaultAny.getFiles === 'function' ? vaultAny.getFiles() : vaultAny.getMarkdownFiles();
			const existingFiles = allFiles.map((f) => ({ path: f.path, basename: f.basename }));
			const messages = buildAuditMessages({
				notePath: fresh.path,
				title: fresh.basename,
				content,
				existingFiles,
				extraInstruction: this.extra,
				maxChars: Math.max(20000, this.plugin.settings.contextChars),
			});
			if (this.closed) return;
			const result = await chatCompletion(this.plugin.getAiConfig(), messages, { signal: controller.signal });
			if (this.closed) return;
			if (!result.trim()) throw new Error(t('modal.error.emptyResult'));
			this.close();
			new ResultModal(this.app, this.plugin, {
				content: result.trim(),
				formatId: 'audit',
				source: content,
				instruction: this.extra,
				messages,
				hideBack: true,
			}).open();
		} catch (e) {
			if (this.closed || e instanceof AiCancelledError || controller.signal.aborted) return;
			this.showError(errText(e));
		} finally {
			if (this.abortController === controller) this.abortController = null;
			this.setLoading(false);
		}
	}

	onClose(): void {
		this.closed = true;
		this.abortController?.abort();
		this.abortController = null;
		this.contentEl.empty();
	}
}
