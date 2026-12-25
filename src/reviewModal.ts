import { App, Modal, Setting, TFile } from 'obsidian';
import type AiNotesPlugin from './main';
import { AiCancelledError, chatCompletion, normalizeBaseUrl } from './ai';
import { ResultModal } from './modals';
import { REVIEW_PRESETS, ReviewPreset, buildReviewMessages, collectPeriodNotes } from './review';
import { errText } from './utils';
import { t } from './i18n';

export class PeriodReviewModal extends Modal {
	private plugin: AiNotesPlugin;
	private period: ReviewPreset = 'thisWeek';
	private folder = '';
	private extra = '';
	private errorEl!: HTMLElement;
	private generateBtn!: HTMLButtonElement;
	private loading = false;
	private closed = false;
	private abortController: AbortController | null = null;

	constructor(app: App, plugin: AiNotesPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.closed = false;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('review.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('review.hint') });

		new Setting(contentEl)
			.setName(t('review.period.name'))
			.setDesc(t('review.period.desc'))
			.addDropdown((dd) => {
				dd.selectEl.addClass('ai-notes-review-period');
				for (const preset of REVIEW_PRESETS) dd.addOption(preset, t(`review.period.${preset}`));
				dd.setValue(this.period);
				dd.onChange((value) => {
					this.period = value as ReviewPreset;
				});
			});

		new Setting(contentEl)
			.setName(t('review.folder.name'))
			.setDesc(t('review.folder.desc'))
			.addText((text) => {
				text.inputEl.addClass('ai-notes-review-folder');
				text.setPlaceholder(t('review.folder.placeholder'));
				text.setValue(this.folder);
				text.onChange((value) => {
					this.folder = value;
				});
			});

		new Setting(contentEl)
			.setName(t('review.extra.name'))
			.addText((text) => {
				text.inputEl.addClass('ai-notes-review-extra');
				text.setPlaceholder(t('review.extra.placeholder'));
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
			cls: 'mod-cta ai-notes-review-generate',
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
		const files = this.app.vault.getMarkdownFiles().map((f) => ({
			path: f.path,
			basename: f.basename,
			mtime: f.stat.mtime,
		}));
		const collected = collectPeriodNotes(files, this.period, {
			folder: this.folder,
			now: new Date(),
		});
		if (collected.length === 0) {
			this.showError(t('review.error.noNotes'));
			return;
		}

		this.showError('');
		this.setLoading(true);
		const controller = new AbortController();
		this.abortController = controller;
		try {
			const notes = await Promise.all(
				collected.map(async (item) => {
					let content = '';
					const file = this.app.vault.getAbstractFileByPath(item.path);
					if (file instanceof TFile) {
						try {
							content = await this.app.vault.cachedRead(file);
						} catch {
							content = '';
						}
					}
					return { path: item.path, basename: item.basename, content };
				}),
			);
			if (this.closed) return;
			const messages = buildReviewMessages({
				periodLabel: t(`review.period.${this.period}`),
				notes,
				extraInstruction: this.extra,
				now: new Date(),
				maxChars: Math.max(8000, this.plugin.settings.contextChars),
			});
			const result = await chatCompletion(this.plugin.getAiConfig(), messages, { signal: controller.signal });
			if (this.closed) return;
			if (!result.trim()) throw new Error(t('modal.error.emptyResult'));
			const source = notes.map((n) => `### ${n.basename} (${n.path})\n\n${n.content}`).join('\n\n---\n\n');
			this.close();
			new ResultModal(this.app, this.plugin, {
				content: result.trim(),
				formatId: 'review',
				source,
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
