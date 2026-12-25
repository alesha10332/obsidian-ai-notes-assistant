import { App, Component, MarkdownRenderer, Modal, Notice, Setting, SuggestModal, TFile, normalizePath } from 'obsidian';
import type AiNotesPlugin from './main';
import { FORMAT_IDS, FormatId, getFormat } from './types';
import { AiCancelledError, buildGenerationMessages, chatCompletion, normalizeBaseUrl } from './ai';
import type { ApiMessage } from './ai';
import { buildInsertBlock, errText, formatDate } from './utils';
import { insertBlockIntoNote } from './insert';
import { getTemplates } from './templates';
import { imageFromClipboard, readImageFile } from './image';
import { t } from './i18n';

export interface ProcessOptions {
	text?: string;
	format?: FormatId;
	instruction?: string;
	/** Путь исходной заметки без .md — для обратных ссылок [[...]]. */
	sourceNote?: string;
	/** Прикреплённое изображение (data:image/...;base64,...). */
	imageDataUrl?: string;
}

export class ProcessModal extends Modal {
	private plugin: AiNotesPlugin;
	private options: ProcessOptions;
	private sourceEl!: HTMLTextAreaElement;
	private formatSelect!: HTMLSelectElement;
	private instructionEl!: HTMLInputElement;
	private instructionSetting!: Setting;
	private errorEl!: HTMLElement;
	private generateBtn!: HTMLButtonElement;
	private loading = false;
	private closed = false;
	private abortController: AbortController | null = null;
	private imageDataUrl = '';
	private imageInputEl: HTMLInputElement | null = null;
	private imagePreviewEl: HTMLElement | null = null;
	private readonly onPaste = (evt: Event): void => {
		const file = imageFromClipboard((evt as ClipboardEvent).clipboardData);
		if (!file) return;
		evt.preventDefault();
		void this.applyImageFile(file);
	};

	constructor(app: App, plugin: AiNotesPlugin, options: ProcessOptions = {}) {
		super(app);
		this.plugin = plugin;
		this.options = options;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.closed = false;
		this.imageDataUrl = this.options.imageDataUrl ?? '';
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('modal.builder.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('modal.builder.hint') });

		contentEl.createEl('label', { cls: 'ai-notes-label', text: t('modal.sourceLabel') });
		this.sourceEl = contentEl.createEl('textarea', { cls: 'ai-notes-source' });
		this.sourceEl.rows = 7;
		this.sourceEl.placeholder = t('modal.sourcePlaceholder');
		this.sourceEl.value = this.options.text ?? '';
		this.sourceEl.addEventListener('keydown', (evt: KeyboardEvent) => {
			if (evt.key === 'Enter' && (evt.ctrlKey || evt.metaKey)) {
				evt.preventDefault();
				void this.generate();
			}
		});

		// Прикрепление изображения (скриншот/фото): кнопка выбора файла или вставка из буфера.
		const imageRow = contentEl.createDiv({ cls: 'ai-notes-image-row' });
		const attachBtn = imageRow.createEl('button', {
			cls: 'ai-notes-image-attach',
			text: t('modal.image.attach'),
			attr: { type: 'button' },
		});
		this.imageInputEl = imageRow.createEl('input', {
			cls: 'ai-notes-image-input',
			attr: { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' },
		});
		this.imageInputEl.type = 'file';
		attachBtn.onclick = () => this.imageInputEl?.click();
		this.imageInputEl.onchange = () => {
			const file = this.imageInputEl?.files?.[0];
			if (file) void this.applyImageFile(file);
			if (this.imageInputEl) this.imageInputEl.value = '';
		};
		this.imagePreviewEl = contentEl.createDiv({ cls: 'ai-notes-image-preview' });
		this.renderImagePreview();
		this.modalEl.addEventListener('paste', this.onPaste);

		new Setting(contentEl)
			.setName(t('modal.templateName'))
			.setDesc(t('modal.templateDesc'))
			.addDropdown((dd) => {
				dd.selectEl.addClass('ai-notes-template-select');
				dd.addOption('', t('template.none'));
				for (const tpl of getTemplates()) dd.addOption(tpl.id, tpl.label);
				dd.setValue('');
				dd.onChange((value) => {
					const tpl = getTemplates().find((x) => x.id === value);
					if (!tpl) return;
					if (this.formatSelect) this.formatSelect.value = tpl.format;
					if (this.instructionEl) this.instructionEl.value = tpl.instruction;
					this.updateInstructionUi(tpl.format);
				});
			});

		new Setting(contentEl)
			.setName(t('modal.formatName'))
			.setDesc(t('modal.formatDesc'))
			.addDropdown((dd) => {
				dd.selectEl.addClass('ai-notes-format-select');
				for (const id of FORMAT_IDS) dd.addOption(id, getFormat(id).label);
				dd.setValue(this.options.format ?? 'checklist');
				dd.onChange((value) => this.updateInstructionUi(value as FormatId));
				this.formatSelect = dd.selectEl;
			});

		this.instructionSetting = new Setting(contentEl).addText((text) => {
			text.inputEl.addClass('ai-notes-instruction');
			text.setValue(this.options.instruction ?? '');
			text.onChange((value) => {
				this.instructionEl.value = value;
			});
			this.instructionEl = text.inputEl;
			this.instructionEl.addEventListener('keydown', (evt: KeyboardEvent) => {
				if (evt.key === 'Enter' && (evt.ctrlKey || evt.metaKey)) {
					evt.preventDefault();
					void this.generate();
				}
			});
		});

		this.errorEl = contentEl.createDiv({ cls: 'ai-notes-error' });

		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		this.generateBtn = btnRow.createEl('button', { text: t('modal.btn.generate'), cls: 'mod-cta' });
		this.generateBtn.onclick = () => {
			void this.generate();
		};

		this.updateInstructionUi(this.options.format ?? 'checklist');
		this.sourceEl.focus();
	}

	private updateInstructionUi(formatId: FormatId): void {
		if (formatId === 'custom') {
			this.instructionSetting.setName(t('modal.instructionCustomName'));
			this.instructionSetting.setDesc(t('modal.instructionCustomDesc'));
			this.instructionEl.placeholder = t('modal.instructionCustomPlaceholder');
		} else {
			this.instructionSetting.setName(t('modal.instructionExtraName'));
			this.instructionSetting.setDesc(t('modal.instructionExtraDesc'));
			this.instructionEl.placeholder = t('modal.instructionExtraPlaceholder');
		}
	}

	private async applyImageFile(file: File): Promise<void> {
		try {
			const dataUrl = await readImageFile(file);
			if (this.closed) return;
			this.imageDataUrl = dataUrl;
			this.showError('');
			this.renderImagePreview();
		} catch (e) {
			this.showError(errText(e));
		}
	}

	private renderImagePreview(): void {
		const preview = this.imagePreviewEl;
		if (!preview) return;
		preview.empty();
		if (!this.imageDataUrl) return;
		preview.addClass('is-active');
		const img = preview.createEl('img', { cls: 'ai-notes-image-thumb' });
		img.src = this.imageDataUrl;
		img.alt = t('modal.image.alt');
		const removeBtn = preview.createEl('button', {
			cls: 'ai-notes-image-remove',
			text: t('modal.image.remove'),
			attr: { type: 'button' },
		});
		removeBtn.onclick = () => {
			this.imageDataUrl = '';
			this.renderImagePreview();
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
		const source = this.sourceEl.value.trim();
		const formatId = (this.formatSelect?.value ?? 'checklist') as FormatId;
		const instruction = (this.instructionEl?.value ?? '').trim();
		const hasImage = Boolean(this.imageDataUrl);

		if (!source && !hasImage) {
			this.showError(t('modal.error.emptySource'));
			return;
		}
		if (formatId === 'custom' && !instruction) {
			this.showError(t('modal.error.emptyInstruction'));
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
			const messages = buildGenerationMessages(formatId, source, instruction, {
				imageDataUrl: hasImage ? this.imageDataUrl : undefined,
				sourceNote: this.options.sourceNote,
				today: formatDate(new Date()),
			});
			const result = await chatCompletion(this.plugin.getAiConfig(), messages, { signal: controller.signal });
			if (this.closed) return;
			if (!result.trim()) throw new Error(t('modal.error.emptyResult'));
			this.close();
			new ResultModal(this.app, this.plugin, {
				content: result.trim(),
				formatId,
				source,
				instruction,
				messages,
				imageDataUrl: hasImage ? this.imageDataUrl : undefined,
				sourceNote: this.options.sourceNote,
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
		this.modalEl?.removeEventListener('paste', this.onPaste);
		this.contentEl.empty();
	}
}

/** Куда применить результат инлайн-команды (@Алиас …) в заметке. */
export interface InlineResultTarget {
	filePath: string;
	line: number;
	lineText: string;
	alias: string;
}

export interface ResultData {
	content: string;
	formatId: FormatId;
	source: string;
	instruction: string;
	/** Готовые сообщения запроса (для точной регенерации, в т.ч. с изображением/особым промптом). */
	messages?: ApiMessage[];
	imageDataUrl?: string;
	sourceNote?: string;
	/** Скрыть кнопку «Назад» (для отдельных сценариев: итоги периода, аудит). */
	hideBack?: boolean;
	/** Режим инлайн-команды: заменить @-строку или вставить под ней. */
	inline?: InlineResultTarget;
}

export class ResultModal extends Modal {
	private plugin: AiNotesPlugin;
	private data: ResultData;
	private resultEl!: HTMLTextAreaElement;
	private targetLabelEl!: HTMLElement;
	private insertBtn!: HTMLButtonElement;
	private regenBtn!: HTMLButtonElement;
	private targetFile: TFile | null = null;
	private inserting = false;
	private regenerating = false;
	private inlineButtons: HTMLButtonElement[] = [];
	private previewEl!: HTMLElement;
	private previewToggleBtn!: HTMLButtonElement;
	private resultMode: 'preview' | 'edit' = 'preview';
	private renderComponent: Component | null = null;

	constructor(app: App, plugin: AiNotesPlugin, data: ResultData) {
		super(app);
		this.plugin = plugin;
		this.data = data;
	}

	onOpen(): void {
		const { contentEl } = this;
		const inline = this.data.inline;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('modal.result.title') });
		contentEl.createEl('p', {
			cls: 'ai-notes-hint',
			text: inline ? t('inline.result.hint') : t('modal.result.hint'),
		});

		const resultWrap = contentEl.createDiv({ cls: 'ai-notes-result-wrap' });
		const resultToolbar = resultWrap.createDiv({ cls: 'ai-notes-result-toolbar' });
		this.previewToggleBtn = resultToolbar.createEl('button', {
			cls: 'ai-notes-result-toggle',
			text: t('modal.result.edit'),
			attr: { type: 'button' },
		});
		this.previewToggleBtn.onclick = () => this.toggleResultMode();
		this.previewEl = resultWrap.createDiv({ cls: 'ai-notes-result-preview markdown-rendered' });
		this.resultEl = resultWrap.createEl('textarea', { cls: 'ai-notes-result' });
		this.resultEl.rows = 12;
		this.resultEl.value = this.data.content;
		this.setResultMode('preview');

		if (inline) {
			contentEl.createDiv({
				cls: 'ai-notes-inline-info',
				text: t('inline.result.target', { path: inline.filePath, alias: inline.alias }),
			});
		} else {
			const targetBox = contentEl.createDiv({ cls: 'ai-notes-target' });
			this.targetLabelEl = targetBox.createSpan({
				cls: 'ai-notes-target-label',
				text: t('modal.result.noTarget'),
			});
			const pickBtn = targetBox.createEl('button', { text: t('modal.btn.chooseNote'), cls: 'ai-notes-choose-note' });
			pickBtn.onclick = () => this.pickTarget();
		}

		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		if (!inline && !this.data.hideBack) {
			const backBtn = btnRow.createEl('button', { text: t('modal.btn.back') });
			backBtn.onclick = () => {
				this.close();
				new ProcessModal(this.app, this.plugin, {
					text: this.data.source,
					format: this.data.formatId,
					instruction: this.data.instruction,
					sourceNote: this.data.sourceNote,
					imageDataUrl: this.data.imageDataUrl,
				}).open();
			};
		}
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		this.regenBtn = btnRow.createEl('button', { text: t('modal.regenerate'), cls: 'ai-notes-regenerate' });
		this.regenBtn.onclick = () => {
			void this.regenerate();
		};
		if (inline) {
			this.inlineButtons = [];
			const belowBtn = btnRow.createEl('button', { text: t('inline.result.below'), cls: 'ai-notes-inline-below' });
			belowBtn.onclick = () => {
				void this.applyInline('below');
			};
			const otherBtn = btnRow.createEl('button', { text: t('inline.result.other'), cls: 'ai-notes-inline-other' });
			otherBtn.onclick = () => this.pickInlineOther();
			const replaceBtn = btnRow.createEl('button', {
				text: t('inline.result.replace'),
				cls: 'mod-cta ai-notes-inline-replace',
			});
			replaceBtn.onclick = () => {
				void this.applyInline('replace');
			};
			this.inlineButtons.push(belowBtn, otherBtn, replaceBtn);
		} else {
			this.insertBtn = btnRow.createEl('button', { text: t('modal.btn.insert'), cls: 'mod-cta ai-notes-insert' });
			this.insertBtn.disabled = true;
			this.insertBtn.onclick = () => {
				void this.insert();
			};
		}
	}

	private ensureRenderComponent(): Component {
		if (!this.renderComponent) {
			this.renderComponent = new Component();
			this.renderComponent.load();
		}
		return this.renderComponent;
	}

	private renderPreview(): void {
		if (!this.previewEl) return;
		this.previewEl.empty();
		const content = this.resultEl.value;
		if (!content.trim()) {
			this.previewEl.createDiv({ cls: 'ai-notes-hint', text: t('modal.error.emptyResultText') });
			return;
		}
		void MarkdownRenderer.render(this.app, content, this.previewEl, '', this.ensureRenderComponent());
	}

	private setResultMode(mode: 'preview' | 'edit'): void {
		this.resultMode = mode;
		if (!this.previewEl || !this.resultEl || !this.previewToggleBtn) return;
		if (mode === 'preview') {
			this.renderPreview();
			this.previewEl.removeClass('is-hidden');
			this.resultEl.addClass('is-hidden');
			this.previewToggleBtn.setText(t('modal.result.edit'));
		} else {
			this.previewEl.addClass('is-hidden');
			this.resultEl.removeClass('is-hidden');
			this.previewToggleBtn.setText(t('modal.result.preview'));
			this.resultEl.focus();
		}
	}

	private toggleResultMode(): void {
		this.setResultMode(this.resultMode === 'preview' ? 'edit' : 'preview');
	}

	private async regenerate(): Promise<void> {
		if (this.regenerating) return;
		this.regenerating = true;
		this.regenBtn.disabled = true;
		this.regenBtn.setText(t('modal.btn.generating'));
		try {
			const messages =
				this.data.messages && this.data.messages.length > 0
					? this.data.messages
					: buildGenerationMessages(this.data.formatId, this.data.source, this.data.instruction, {
							imageDataUrl: this.data.imageDataUrl,
							sourceNote: this.data.sourceNote,
							today: formatDate(new Date()),
						});
			const result = await chatCompletion(this.plugin.getAiConfig(), messages);
			if (!this.resultEl.isConnected) return;
			if (!result.trim()) throw new Error(t('modal.error.emptyResult'));
			this.resultEl.value = result.trim();
			this.renderPreview();
		} catch (e) {
			new Notice(errText(e));
		} finally {
			this.regenerating = false;
			if (this.regenBtn.isConnected) {
				this.regenBtn.disabled = false;
				this.regenBtn.setText(t('modal.regenerate'));
			}
		}
	}

	private pickTarget(): void {
		new NotePickerModal(this.app, this.plugin, (file) => {
			this.targetFile = file;
			this.targetLabelEl.setText(t('modal.result.targetPrefix', { path: file.path }));
			this.targetLabelEl.addClass('is-set');
			this.insertBtn.disabled = false;
		}).open();
	}

	private async insert(): Promise<void> {
		if (this.inserting) return;
		const content = this.resultEl.value.trim();
		if (!content) {
			new Notice(t('modal.error.emptyResultText'));
			return;
		}
		if (!this.targetFile) {
			new Notice(t('modal.error.noTarget'));
			return;
		}
		this.inserting = true;
		this.insertBtn.disabled = true;
		this.insertBtn.setText(t('modal.btn.inserting'));
		try {
			const fresh = this.app.vault.getAbstractFileByPath(this.targetFile.path);
			if (!(fresh instanceof TFile)) throw new Error(t('modal.error.noteGone', { path: this.targetFile.path }));
			const block = buildInsertBlock(content, this.data.formatId, this.plugin.settings);
			await insertBlockIntoNote(this.app, fresh, block);
			new Notice(t('modal.notice.inserted', { name: fresh.basename }));
			this.close();
		} catch (e) {
			new Notice(t('modal.notice.insertFailed', { err: errText(e) }));
			this.inserting = false;
			this.insertBtn.disabled = false;
			this.insertBtn.setText(t('modal.btn.insert'));
		}
	}

	private setInlineBusy(busy: boolean): void {
		for (const btn of this.inlineButtons) btn.disabled = busy;
	}

	private async applyInline(mode: 'replace' | 'below'): Promise<void> {
		const inline = this.data.inline;
		if (!inline || this.inserting) return;
		const content = this.resultEl.value.trim();
		if (!content) {
			new Notice(t('modal.error.emptyResultText'));
			return;
		}
		this.inserting = true;
		this.setInlineBusy(true);
		try {
			await this.plugin.applyInlineResult(inline.filePath, inline.line, inline.lineText, content, mode);
			new Notice(
				mode === 'replace'
					? t('inline.replaced', { alias: inline.alias })
					: t('inline.insertedBelow', { alias: inline.alias }),
			);
			this.close();
		} catch (e) {
			new Notice(t('inline.error.apply', { err: errText(e) }));
			this.inserting = false;
			this.setInlineBusy(false);
		}
	}

	private pickInlineOther(): void {
		new NotePickerModal(this.app, this.plugin, (file) => {
			void this.insertInlineOther(file);
		}).open();
	}

	private async insertInlineOther(file: TFile): Promise<void> {
		if (this.inserting) return;
		const content = this.resultEl.value.trim();
		if (!content) {
			new Notice(t('modal.error.emptyResultText'));
			return;
		}
		this.inserting = true;
		this.setInlineBusy(true);
		try {
			const fresh = this.app.vault.getAbstractFileByPath(file.path);
			if (!(fresh instanceof TFile)) throw new Error(t('modal.error.noteGone', { path: file.path }));
			const block = buildInsertBlock(content, 'inline', this.plugin.settings);
			await insertBlockIntoNote(this.app, fresh, block);
			new Notice(t('modal.notice.inserted', { name: fresh.basename }));
			this.close();
		} catch (e) {
			new Notice(t('modal.notice.insertFailed', { err: errText(e) }));
			this.inserting = false;
			this.setInlineBusy(false);
		}
	}

	onClose(): void {
		if (this.renderComponent) {
			try {
				this.renderComponent.unload();
			} catch {
				// ignore
			}
			this.renderComponent = null;
		}
		this.contentEl.empty();
	}
}

type NotePickerItem = { kind: 'file'; file: TFile } | { kind: 'create'; name: string };

export class NotePickerModal extends SuggestModal<NotePickerItem> {
	private plugin: AiNotesPlugin;
	private onPick: (file: TFile) => void;

	constructor(app: App, plugin: AiNotesPlugin, onPick: (file: TFile) => void) {
		super(app);
		this.plugin = plugin;
		this.onPick = onPick;
		this.limit = 50;
		this.setPlaceholder(t('picker.placeholder'));
		this.emptyStateText = t('picker.empty');
	}

	getSuggestions(query: string): NotePickerItem[] {
		const q = query.trim();
		const files = this.app.vault.getMarkdownFiles();
		if (!q) {
			return files
				.slice()
				.sort((a, b) => b.stat.mtime - a.stat.mtime)
				.slice(0, 30)
				.map((file): NotePickerItem => ({ kind: 'file', file }));
		}
		const ql = q.toLowerCase();
		const ranked = files
			.map((file) => {
				const title = file.basename.toLowerCase();
				const path = file.path.toLowerCase();
				let score = 0;
				if (title === ql) score = 4;
				else if (title.startsWith(ql)) score = 3;
				else if (title.includes(ql)) score = 2;
				else if (path.includes(ql)) score = 1;
				return { file, score };
			})
			.filter((x) => x.score > 0)
			.sort((a, b) => b.score - a.score || b.file.stat.mtime - a.file.stat.mtime)
			.slice(0, 40)
			.map((x): NotePickerItem => ({ kind: 'file', file: x.file }));

		const exactPath = normalizePath(ql.endsWith('.md') ? q : `${q}.md`).toLowerCase();
		const exactExists = files.some((f) => f.path.toLowerCase() === exactPath);
		if (!exactExists) ranked.push({ kind: 'create', name: q });
		return ranked;
	}

	renderSuggestion(item: NotePickerItem, el: HTMLElement): void {
		if (item.kind === 'file') {
			el.createDiv({ cls: 'ai-notes-suggest-title', text: item.file.basename });
			const folder = item.file.parent?.path;
			el.createDiv({
				cls: 'ai-notes-suggest-path',
				text: folder && folder !== '/' ? folder : t('picker.rootFolder'),
			});
		} else {
			el.createDiv({ cls: 'ai-notes-suggest-title', text: t('picker.createItem', { name: item.name }) });
			el.createDiv({ cls: 'ai-notes-suggest-path', text: t('picker.createHint') });
		}
	}

	onChooseSuggestion(item: NotePickerItem, _evt: MouseEvent | KeyboardEvent): void {
		if (item.kind === 'file') {
			this.onPick(item.file);
			return;
		}
		void this.createAndPick(item.name);
	}

	private async createAndPick(name: string): Promise<void> {
		try {
			const file = await this.plugin.createNote(name);
			this.onPick(file);
		} catch (e) {
			new Notice(t('picker.createFailed', { err: errText(e) }));
		}
	}
}
