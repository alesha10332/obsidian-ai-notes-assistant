import { App, Modal, Notice, TFile } from 'obsidian';
import type AiNotesPlugin from './main';
import { AiCancelledError, chatCompletion, normalizeBaseUrl } from './ai';
import { buildRouteMessages, parseRoutePlan } from './route';
import type { RouteItem } from './route';
import { insertBlockIntoNote } from './insert';
import { buildInsertBlock, errText } from './utils';
import { t } from './i18n';

export class RouteModal extends Modal {
	private plugin: AiNotesPlugin;
	private sourceEl!: HTMLTextAreaElement;
	private errorEl!: HTMLElement;
	private analyzeBtn!: HTMLButtonElement;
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
		contentEl.createEl('h2', { text: t('route.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('route.hint') });
		contentEl.createEl('label', { cls: 'ai-notes-label', text: t('route.sourceLabel') });
		this.sourceEl = contentEl.createEl('textarea', { cls: 'ai-notes-source ai-notes-route-source' });
		this.sourceEl.rows = 8;
		this.sourceEl.placeholder = t('route.sourcePlaceholder');
		this.errorEl = contentEl.createDiv({ cls: 'ai-notes-error' });
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		this.analyzeBtn = btnRow.createEl('button', {
			cls: 'mod-cta ai-notes-route-analyze',
			text: t('route.btn.analyze'),
		});
		this.analyzeBtn.onclick = () => {
			void this.analyze();
		};
		this.sourceEl.focus();
	}

	private showError(message: string): void {
		if (this.errorEl) this.errorEl.setText(message);
	}

	private setLoading(loading: boolean): void {
		this.loading = loading;
		if (!this.analyzeBtn) return;
		this.analyzeBtn.disabled = loading;
		this.analyzeBtn.setText(loading ? t('route.btn.analyzing') : t('route.btn.analyze'));
	}

	private async analyze(): Promise<void> {
		if (this.loading || this.closed) return;
		const source = this.sourceEl.value.trim();
		if (!source) {
			this.showError(t('route.error.emptySource'));
			return;
		}
		if (!normalizeBaseUrl(this.plugin.settings.baseUrl)) {
			this.showError(t('ai.error.noBaseUrl'));
			return;
		}
		this.showError('');
		this.setLoading(true);
		const controller = new AbortController();
		this.abortController = controller;
		try {
			const candidates = await this.plugin.index.search(this.app, source, 6, 900);
			if (this.closed) return;
			const candidatePaths = candidates.map((c) => c.path);
			const messages = buildRouteMessages(
				source,
				candidates.map((c) => ({ path: c.path, title: c.title, excerpt: c.text })),
			);
			const raw = await chatCompletion(this.plugin.getAiConfig(), messages, { signal: controller.signal });
			if (this.closed) return;
			const items = parseRoutePlan(raw, candidatePaths);
			if (items.length === 0) {
				this.showError(t('route.error.noItems'));
				return;
			}
			this.close();
			new RouteResultModal(this.app, this.plugin, { source, items }).open();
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

interface RouteResultData {
	source: string;
	items: RouteItem[];
}

interface RouteRow {
	action: 'append' | 'create';
	path: string;
	checkbox: HTMLInputElement;
	textarea: HTMLTextAreaElement;
}

export class RouteResultModal extends Modal {
	private plugin: AiNotesPlugin;
	private data: RouteResultData;
	private rows: RouteRow[] = [];
	private applyBtn!: HTMLButtonElement;
	private applying = false;

	constructor(app: App, plugin: AiNotesPlugin, data: RouteResultData) {
		super(app);
		this.plugin = plugin;
		this.data = data;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('route.result.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('route.result.hint') });
		const list = contentEl.createDiv({ cls: 'ai-route-list' });
		this.rows = [];
		for (const item of this.data.items) {
			const row = list.createDiv({ cls: `ai-route-item ai-route-item-${item.action}` });
			const checkbox = row.createEl('input', {
				cls: 'ai-route-item-toggle',
				attr: { type: 'checkbox', 'aria-label': item.path },
			});
			checkbox.checked = true;
			const main = row.createDiv({ cls: 'ai-route-item-main' });
			const head = main.createDiv({ cls: 'ai-route-item-head' });
			head.createSpan({
				cls: `ai-route-badge ai-route-badge-${item.action}`,
				text: item.action === 'append' ? t('route.result.append') : t('route.result.create'),
			});
			head.createSpan({ cls: 'ai-route-path', text: `${item.path}.md` });
			if (item.reason) main.createDiv({ cls: 'ai-route-reason', text: item.reason });
			const textarea = main.createEl('textarea', { cls: 'ai-route-item-content' });
			textarea.rows = 4;
			textarea.value = item.content;
			this.rows.push({ action: item.action, path: item.path, checkbox, textarea });
		}
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		this.applyBtn = btnRow.createEl('button', {
			cls: 'mod-cta ai-notes-route-apply',
			text: t('route.result.apply'),
		});
		this.applyBtn.onclick = () => {
			void this.apply();
		};
	}

	private async apply(): Promise<void> {
		if (this.applying) return;
		const selected = this.rows
			.filter((row) => row.checkbox.checked && row.textarea.value.trim())
			.map((row) => ({ action: row.action, path: row.path, content: row.textarea.value.trim() }));
		if (selected.length === 0) {
			new Notice(t('route.result.empty'));
			return;
		}
		this.applying = true;
		this.applyBtn.disabled = true;
		this.applyBtn.setText(t('route.result.applying'));
		const updated = new Set<string>();
		const errors: string[] = [];
		for (const item of selected) {
			try {
				let file: TFile | null = null;
				if (item.action === 'append') {
					const existing = this.app.vault.getAbstractFileByPath(`${item.path}.md`);
					if (existing instanceof TFile) file = existing;
					else throw new Error(t('modal.error.noteGone', { path: `${item.path}.md` }));
				} else {
					file = await this.plugin.createNote(item.path);
				}
				const block = buildInsertBlock(item.content, 'custom', this.plugin.settings);
				await insertBlockIntoNote(this.app, file, block);
				updated.add(file.path);
			} catch (e) {
				errors.push(`${item.path}: ${errText(e)}`);
			}
		}
		if (errors.length > 0) {
			new Notice(t('route.result.failed', { err: errors.join('; ') }));
		} else {
			new Notice(t('route.result.applied', { count: updated.size }));
		}
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
