/* Minimal browser mock of the Obsidian API used by the AI Notes Assistant plugin.
 * Used only by Playwright E2E tests (esbuild alias: obsidian -> this file).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

type DomOpts = {
	cls?: string | string[];
	text?: string;
	attr?: Record<string, string | number | boolean>;
	title?: string;
	type?: string;
	placeholder?: string;
	value?: string;
	href?: string;
};

let domAugmented = false;

export function augmentDom(): void {
	if (domAugmented) return;
	domAugmented = true;
	const proto = HTMLElement.prototype as any;
	const splitTokens = (cls?: string | string[]): string[] =>
		(Array.isArray(cls) ? cls : (cls ?? '').split(/\s+/)).filter(Boolean);
	const applyOpts = (el: any, o?: DomOpts | string): void => {
		if (typeof o === 'string') {
			el.className = o;
			return;
		}
		if (!o) return;
		if (o.cls) for (const c of splitTokens(o.cls)) el.classList.add(c);
		if (o.text !== undefined) el.textContent = o.text;
		if (o.attr) for (const [k, v] of Object.entries(o.attr)) el.setAttribute(k, String(v));
		if (o.title !== undefined) el.title = o.title;
		if (o.type !== undefined) el.type = o.type;
		if (o.placeholder !== undefined) el.placeholder = o.placeholder;
		if (o.value !== undefined) el.value = o.value;
		if (o.href !== undefined) el.href = o.href;
	};
	proto.empty = function (): void {
		this.replaceChildren();
	};
	proto.addClass = function (...cls: string[]): void {
		for (const c of splitTokens(cls)) this.classList.add(c);
	};
	proto.removeClass = function (...cls: string[]): void {
		for (const c of splitTokens(cls)) this.classList.remove(c);
	};
	proto.toggleClass = function (cls: string, value?: boolean): void {
		if (value === undefined) this.classList.toggle(cls);
		else this.classList.toggle(cls, !!value);
	};
	proto.hasClass = function (cls: string): boolean {
		return this.classList.contains(cls);
	};
	proto.setText = function (text: unknown): void {
		this.textContent = text == null ? '' : String(text);
	};
	proto.setAttr = function (name: string, value: unknown): void {
		if (value === null || value === undefined) this.removeAttribute(name);
		else this.setAttribute(name, String(value));
	};
	proto.appendText = function (text: unknown): void {
		this.appendChild(document.createTextNode(String(text ?? '')));
	};
	proto.createEl = function (tag: string, o?: DomOpts | string, cb?: (el: any) => void): any {
		const el = document.createElement(tag);
		applyOpts(el, o);
		this.appendChild(el);
		if (typeof cb === 'function') cb(el);
		return el;
	};
	proto.createDiv = function (o?: DomOpts | string, cb?: (el: any) => void): any {
		return this.createEl('div', o, cb);
	};
	proto.createSpan = function (o?: DomOpts | string, cb?: (el: any) => void): any {
		return this.createEl('span', o, cb);
	};
}

// ---------- requestUrl ----------
export async function requestUrl(param: any): Promise<any> {
	const opts = typeof param === 'string' ? { url: param } : param;
	const method = (opts.method || 'GET') as string;
	const headers = (opts.headers || {}) as Record<string, string>;
	const body = opts.body;
	const shouldThrow = opts.throw !== false;
	const resp = await fetch(opts.url, { method, headers, body });
	const text = await resp.text();
	let json: any = null;
	try {
		json = text ? JSON.parse(text) : null;
	} catch {
		json = null;
	}
	const result = {
		status: resp.status,
		headers: Object.fromEntries(resp.headers.entries()),
		text,
		json,
		arrayBuffer: new ArrayBuffer(0),
	};
	if (resp.status >= 400 && shouldThrow) {
		const err: any = new Error(`Request failed, status ${resp.status}`);
		err.status = resp.status;
		throw err;
	}
	return result;
}

// ---------- Basic classes / helpers ----------
export function normalizePath(path: string): string {
	return String(path ?? '')
		.replace(/\\/g, '/')
		.replace(/\/+/g, '/')
		.replace(/^\/+|\/+$/g, '');
}

export class TFile {
	path: string;
	basename: string;
	extension: string;
	stat: { mtime: number; ctime: number; size: number };
	parent: { path: string };

	constructor(path: string, mtime: number = Date.now(), size = 0) {
		this.path = path;
		const name = path.split('/').pop() ?? path;
		const dot = name.lastIndexOf('.');
		this.basename = dot > 0 ? name.slice(0, dot) : name;
		this.extension = dot > 0 ? name.slice(dot + 1) : '';
		this.stat = { mtime, ctime: mtime, size };
		const parts = path.split('/');
		parts.pop();
		this.parent = { path: parts.length ? parts.join('/') : '/' };
	}
}

class MockVault {
	files = new Map<string, { file: TFile; content: string }>();
	folders = new Set<string>();

	seed(path: string, content: string): TFile {
		const file = new TFile(path, Date.now(), content.length);
		this.files.set(path, { file, content });
		return file;
	}

	getMarkdownFiles(): TFile[] {
		return Array.from(this.files.values())
			.map((x) => x.file)
			.filter((f) => f.extension === 'md');
	}

	getAbstractFileByPath(path: string): any {
		const entry = this.files.get(path);
		if (entry) return entry.file;
		if (this.folders.has(path)) {
			return { path, name: path.split('/').pop() ?? path };
		}
		return null;
	}

	async cachedRead(file: TFile): Promise<string> {
		const entry = this.files.get(file.path);
		if (!entry) throw new Error(`File not found: ${file.path}`);
		return entry.content;
	}

	async read(file: TFile): Promise<string> {
		return this.cachedRead(file);
	}

	async readFile(path: string): Promise<string> {
		const entry = this.files.get(path);
		if (!entry) throw new Error(`File not found: ${path}`);
		return entry.content;
	}

	listFiles(): string[] {
		return Array.from(this.files.keys());
	}

	async create(path: string, data = ''): Promise<TFile> {
		if (this.files.has(path)) throw new Error(`File already exists: ${path}`);
		return this.seed(path, data);
	}

	async createFolder(path: string): Promise<void> {
		if (this.folders.has(path) || this.files.has(path)) throw new Error(`Already exists: ${path}`);
		this.folders.add(path);
	}

	async process(file: TFile, fn: (data: string) => string): Promise<string> {
		const entry = this.files.get(file.path);
		if (!entry) throw new Error(`File not found: ${file.path}`);
		entry.content = fn(entry.content);
		entry.file.stat.size = entry.content.length;
		entry.file.stat.mtime = Date.now();
		return entry.content;
	}
}

/** Язык интерфейса Obsidian (для detectLocale в E2E). */
export function getLanguage(): string {
	return 'en';
}

export class MarkdownView {
	file: TFile | null = null;
	containerEl: HTMLElement;
	editor: any;

	constructor(file: TFile | null = null, content = '') {
		this.file = file;
		this.containerEl = document.createElement('div');
		let text = content;
		const posToOffset = (pos: { line?: number; ch?: number; offset?: number } | null | undefined): number => {
			if (!pos) return text.length;
			if (typeof pos.offset === 'number') return pos.offset;
			const lines = text.split('\n');
			let off = 0;
			for (let i = 0; i < Math.min(pos.line ?? 0, lines.length); i++) off += lines[i].length + 1;
			return off + Math.min(pos.ch ?? 0, lines[pos.line ?? 0]?.length ?? 0);
		};
		const offsetToPos = (offset: number): { line: number; ch: number } => {
			const safe = Math.max(0, Math.min(offset, text.length));
			const before = text.slice(0, safe).split('\n');
			return { line: before.length - 1, ch: before[before.length - 1].length };
		};
		const editor: any = {
			selection: '',
			cursor: { line: 0, ch: 0 },
			getSelection: () => editor.selection,
			getValue: () => text,
			setValue: (v: string) => {
				text = v;
			},
			getLine: (n: number) => text.split('\n')[n] ?? '',
			lineCount: () => text.split('\n').length,
			getCursor: () => editor.cursor,
			setCursor: (pos: any, ch?: number) => {
				if (typeof pos === 'number') editor.cursor = { line: pos, ch: ch ?? 0 };
				else if (pos) editor.cursor = { line: pos.line ?? 0, ch: pos.ch ?? 0 };
			},
			offsetToPos,
			posToOffset,
			replaceRange: (insert: string, from: any, to?: any) => {
				const fromOff = posToOffset(from);
				const toOff = to ? posToOffset(to) : text.length;
				text = text.slice(0, fromOff) + insert + text.slice(toOff);
			},
		};
		this.editor = editor;
	}
}

class MockWorkspace {
	app: any;
	viewCreators = new Map<string, (leaf: any) => any>();
	leaves: any[] = [];
	markdownLeaves: any[] = [];
	handlers = new Map<string, Array<(...args: any[]) => void>>();
	activeMarkdown: MarkdownView | null = null;
	activeFile: TFile | null = null;

	constructor(app: any) {
		this.app = app;
	}

	on(event: string, cb: (...args: any[]) => void): any {
		const list = this.handlers.get(event) ?? [];
		list.push(cb);
		this.handlers.set(event, list);
		return { event, cb };
	}

	trigger(event: string, ...args: any[]): void {
		for (const cb of this.handlers.get(event) ?? []) cb(...args);
	}

	onLayoutReady(cb: () => void): void {
		cb();
	}

	registerView(type: string, creator: (leaf: any) => any): void {
		this.viewCreators.set(type, creator);
	}

	getActiveViewOfType(cls: any): any {
		if (this.activeMarkdown && this.activeMarkdown instanceof cls) return this.activeMarkdown;
		return null;
	}

	getActiveFile(): TFile | null {
		return this.activeFile ?? this.activeMarkdown?.file ?? null;
	}

	getLeavesOfType(type: string): any[] {
		if (type === 'markdown') return this.markdownLeaves;
		return this.leaves.filter((leaf) => leaf.view?.getViewType?.() === type);
	}

	makeLeaf(side: 'main' | 'right'): any {
		const app = this.app;
		const self = this;
		const containerEl = document.createElement('div');
		containerEl.className = 'workspace-leaf';
		const leaf: any = {
			app,
			side,
			containerEl,
			view: null,
			async setViewState(state: any) {
				const creator = self.viewCreators.get(state.type);
				if (!creator) throw new Error(`No view registered for ${state.type}`);
				const view = creator(leaf);
				leaf.view = view;
				view.app = app;
				if (view.containerEl) {
					view.containerEl.classList.add('workspace-leaf-content');
					view.containerEl.setAttribute('data-type', view.getViewType());
					containerEl.appendChild(view.containerEl);
				}
				if (typeof view.onOpen === 'function') await view.onOpen();
			},
			async openFile(file: TFile) {
				self.activeFile = file;
				const md = self.markdownLeaves.find((l) => l.file === file);
				if (md) self.activeMarkdown = md.view;
			},
		};
		const root = document.getElementById('workspace') ?? document.body;
		root.appendChild(containerEl);
		this.leaves.push(leaf);
		return leaf;
	}

	getRightLeaf(_split: boolean): any {
		const existing = this.leaves.find((l) => l.side === 'right');
		return existing ?? this.makeLeaf('right');
	}

	async revealLeaf(_leaf: any): Promise<void> {
		return;
	}

	getLeaf(_newLeaf?: any): any {
		const self = this;
		return {
			async openFile(file: TFile) {
				self.activeFile = file;
				const md = self.markdownLeaves.find((l) => l.file === file);
				if (md) self.activeMarkdown = md.view;
			},
		};
	}
}

export class Notice {
	noticeEl: HTMLElement;
	message: string;

	constructor(message: string, timeout?: number) {
		this.message = String(message ?? '');
		const container = document.getElementById('notices') ?? document.body;
		this.noticeEl = document.createElement('div');
		this.noticeEl.className = 'notice';
		this.noticeEl.textContent = this.message;
		container.appendChild(this.noticeEl);
		if (timeout && timeout > 0) {
			window.setTimeout(() => this.noticeEl.remove(), timeout);
		}
	}

	setMessage(message: string): void {
		this.message = String(message);
		this.noticeEl.textContent = this.message;
	}

	hide(): void {
		this.noticeEl.remove();
	}
}

export class MarkdownRenderer {
	static async render(_app: any, markdown: string, el: HTMLElement, _sourcePath: string, _component: any): Promise<void> {
		const block = document.createElement('div');
		block.className = 'markdown-rendered';
		block.textContent = String(markdown ?? '');
		el.appendChild(block);
	}
}

export function setIcon(el: HTMLElement, icon: string): void {
	el.setAttribute('data-icon', icon);
}

export class SecretComponent {
	inputEl: HTMLInputElement;
	private changeCb: ((value: string | null) => unknown) | null = null;

	constructor(_app: any, containerEl: HTMLElement) {
		this.inputEl = document.createElement('input');
		this.inputEl.type = 'password';
		this.inputEl.className = 'secret-input';
		containerEl.appendChild(this.inputEl);
		this.inputEl.addEventListener('input', () => {
			this.changeCb?.(this.inputEl.value || null);
		});
	}

	setValue(value: string): this {
		this.inputEl.value = value ?? '';
		return this;
	}

	onChange(cb: (value: string | null) => unknown): this {
		this.changeCb = cb;
		return this;
	}
}

// ---------- Modal / SuggestModal ----------
export class Modal {
	app: any;
	modalEl!: HTMLElement;
	containerEl!: HTMLElement;
	contentEl!: HTMLElement;

	constructor(app: any) {
		this.app = app;
	}

	open(): void {
		this.containerEl = document.createElement('div');
		this.containerEl.className = 'modal-container';
		this.modalEl = document.createElement('div');
		this.modalEl.className = 'modal';
		this.contentEl = document.createElement('div');
		this.contentEl.className = 'modal-content';
		const closeBtn = document.createElement('button');
		closeBtn.className = 'modal-close-button';
		closeBtn.textContent = '×';
		closeBtn.addEventListener('click', () => this.close());
		this.modalEl.appendChild(closeBtn);
		this.modalEl.appendChild(this.contentEl);
		this.containerEl.appendChild(this.modalEl);
		document.body.appendChild(this.containerEl);
		this.onOpen();
	}

	close(): void {
		if (this.containerEl) this.containerEl.remove();
		this.onClose();
	}

	onOpen(): void {
		// override in subclasses
	}

	onClose(): void {
		// override in subclasses
	}
}

export class SuggestModal<T> extends Modal {
	inputEl!: HTMLInputElement;
	resultContainerEl!: HTMLElement;
	limit = 50;
	emptyStateText = 'No results';
	private placeholder = '';
	private items: T[] = [];

	constructor(app: any) {
		super(app);
	}

	setPlaceholder(placeholder: string): void {
		this.placeholder = placeholder;
	}

	open(): void {
		this.containerEl = document.createElement('div');
		this.containerEl.className = 'modal-container';
		this.modalEl = document.createElement('div');
		this.modalEl.className = 'modal';
		this.contentEl = document.createElement('div');
		this.contentEl.className = 'modal-content';
		this.inputEl = document.createElement('input');
		this.inputEl.className = 'prompt-input';
		this.inputEl.type = 'text';
		this.inputEl.placeholder = this.placeholder;
		this.resultContainerEl = document.createElement('div');
		this.resultContainerEl.className = 'prompt-results';
		this.contentEl.appendChild(this.inputEl);
		this.contentEl.appendChild(this.resultContainerEl);
		const closeBtn = document.createElement('button');
		closeBtn.className = 'modal-close-button';
		closeBtn.textContent = '×';
		closeBtn.addEventListener('click', () => this.close());
		this.modalEl.appendChild(closeBtn);
		this.modalEl.appendChild(this.contentEl);
		this.containerEl.appendChild(this.modalEl);
		document.body.appendChild(this.containerEl);
		this.inputEl.addEventListener('input', () => {
			void this.renderSuggestions(this.inputEl.value);
		});
		this.inputEl.addEventListener('keydown', (evt: KeyboardEvent) => {
			if (evt.key === 'Enter' && this.items.length > 0) {
				evt.preventDefault();
				const item = this.items[0];
				this.close();
				this.onChooseSuggestion(item, evt);
			}
		});
		void this.renderSuggestions('');
		this.inputEl.focus();
		this.onOpen();
	}

	private async renderSuggestions(query: string): Promise<void> {
		const items = (await this.getSuggestions(query)) ?? [];
		this.items = items.slice(0, this.limit);
		this.resultContainerEl.replaceChildren();
		if (this.items.length === 0) {
			const empty = document.createElement('div');
			empty.className = 'prompt-empty';
			empty.textContent = this.emptyStateText;
			this.resultContainerEl.appendChild(empty);
			return;
		}
		for (const item of this.items) {
			const row = document.createElement('div');
			row.className = 'suggestion-item';
			this.renderSuggestion(item, row);
			row.addEventListener('click', (evt) => {
				this.close();
				this.onChooseSuggestion(item, evt);
			});
			this.resultContainerEl.appendChild(row);
		}
	}

	getSuggestions(_query: string): T[] | Promise<T[]> {
		return [];
	}

	renderSuggestion(_value: T, _el: HTMLElement): void {
		// override
	}

	onChooseSuggestion(_item: T, _evt: MouseEvent | KeyboardEvent): void {
		// override
	}
}

// ---------- Setting ----------
export class Setting {
	settingEl: HTMLElement;
	infoEl: HTMLElement;
	nameEl: HTMLElement;
	descEl: HTMLElement;
	controlEl: HTMLElement;
	private nameText = '';

	constructor(containerEl: HTMLElement) {
		this.settingEl = document.createElement('div');
		this.settingEl.className = 'setting-item';
		this.infoEl = document.createElement('div');
		this.infoEl.className = 'setting-item-info';
		this.nameEl = document.createElement('div');
		this.nameEl.className = 'setting-item-name';
		this.descEl = document.createElement('div');
		this.descEl.className = 'setting-item-description';
		this.controlEl = document.createElement('div');
		this.controlEl.className = 'setting-item-control';
		this.infoEl.appendChild(this.nameEl);
		this.infoEl.appendChild(this.descEl);
		this.settingEl.appendChild(this.infoEl);
		this.settingEl.appendChild(this.controlEl);
		containerEl.appendChild(this.settingEl);
	}

	setName(name: string): this {
		this.nameText = name;
		this.nameEl.textContent = name;
		return this;
	}

	setDesc(desc: string): this {
		this.descEl.textContent = desc;
		return this;
	}

	setHeading(): this {
		this.settingEl.classList.add('setting-item-heading');
		this.nameEl.textContent = this.nameText;
		return this;
	}

	addText(cb: (text: any) => unknown): this {
		const input = document.createElement('input');
		input.type = 'text';
		this.controlEl.appendChild(input);
		const comp: any = {
			inputEl: input,
			setValue(v: string) {
				input.value = v;
				return comp;
			},
			setPlaceholder(p: string) {
				input.placeholder = p;
				return comp;
			},
			onChange(fn: (v: string) => void) {
				input.addEventListener('input', () => fn(input.value));
				return comp;
			},
		};
		cb(comp);
		return this;
	}

	addDropdown(cb: (dd: any) => unknown): this {
		const select = document.createElement('select');
		this.controlEl.appendChild(select);
		const comp: any = {
			selectEl: select,
			addOption(value: string, label: string) {
				const opt = document.createElement('option');
				opt.value = value;
				opt.textContent = label;
				select.appendChild(opt);
				return comp;
			},
			setValue(v: string) {
				select.value = v;
				return comp;
			},
			onChange(fn: (v: string) => void) {
				select.addEventListener('change', () => fn(select.value));
				return comp;
			},
		};
		cb(comp);
		return this;
	}

	addToggle(cb: (toggle: any) => unknown): this {
		const input = document.createElement('input');
		input.type = 'checkbox';
		this.controlEl.appendChild(input);
		const comp: any = {
			setValue(v: boolean) {
				input.checked = v;
				return comp;
			},
			onChange(fn: (v: boolean) => void) {
				input.addEventListener('change', () => fn(input.checked));
				return comp;
			},
		};
		cb(comp);
		return this;
	}

	addButton(cb: (btn: any) => unknown): this {
		const button = document.createElement('button');
		this.controlEl.appendChild(button);
		const comp: any = {
			buttonEl: button,
			setButtonText(text: string) {
				button.textContent = text;
				return comp;
			},
			setDisabled(disabled: boolean) {
				button.disabled = !!disabled;
				return comp;
			},
			onClick(fn: () => void) {
				button.addEventListener('click', () => fn());
				return comp;
			},
		};
		cb(comp);
		return this;
	}

	addComponent<T>(cb: (el: HTMLElement) => T): this {
		const el = document.createElement('div');
		this.controlEl.appendChild(el);
		cb(el);
		return this;
	}
}

// ---------- Plugin / Views ----------
export class PluginSettingTab {
	app: any;
	plugin: any;
	containerEl: HTMLElement;

	constructor(app: any, plugin: any) {
		this.app = app;
		this.plugin = plugin;
		this.containerEl = document.createElement('div');
	}

	display(): void {
		// override
	}

	hide(): void {
		// override
	}
}

export class Component {
	load(): void {
		// no-op in browser mock
	}

	unload(): void {
		// no-op in browser mock
	}
}

export class Plugin {
	app: any;
	manifest: any;

	constructor(app: any, manifest: any = {}) {
		this.app = app;
		this.manifest = manifest;
	}

	addRibbonIcon(icon: string, title: string, cb: () => void): HTMLElement {
		const el = document.createElement('button');
		el.className = 'ribbon-btn';
		el.setAttribute('data-icon', icon);
		el.setAttribute('aria-label', title);
		el.title = title;
		el.addEventListener('click', () => cb());
		const ribbon = document.getElementById('ribbon') ?? document.body;
		ribbon.appendChild(el);
		return el;
	}

	addCommand(command: any): any {
		this.app.commands[`${this.manifest.id}:${command.id}`] = command;
		return command;
	}

	registerView(type: string, creator: (leaf: any) => any): void {
		this.app.workspace.registerView(type, creator);
	}

	registerEditorSuggest(_suggest: any): void {
		// no-op in browser mock
	}

	registerEvent(_ref: any): void {
		// no-op
	}

	registerDomEvent(el: EventTarget, type: string, cb: EventListener): void {
		el.addEventListener(type, cb);
	}

	registerInterval(_id: number): number {
		return _id;
	}

	addSettingTab(tab: any): void {
		this.app.settingTabs.push(tab);
	}

	async loadData(): Promise<any> {
		const data = this.app.pluginData[this.manifest.id];
		return data ? JSON.parse(JSON.stringify(data)) : null;
	}

	async saveData(data: any): Promise<void> {
		this.app.pluginData[this.manifest.id] = JSON.parse(JSON.stringify(data));
	}

	onload(): void | Promise<void> {
		// override
	}

	onunload(): void {
		// override
	}
}

// ---------- EditorSuggest (no-op mock for @alias autocomplete) ----------
export class EditorSuggest<T> {
	app: any;
	context: any = null;
	limit = 50;

	constructor(app: any) {
		this.app = app;
	}

	setInstructions(_instructions: any): void {
		// no-op
	}

	close(): void {
		// no-op
	}
}

export class ItemView {
	app: any;
	leaf: any;
	containerEl: HTMLElement;
	contentEl: HTMLElement;
	scope: any = null;

	constructor(leaf: any) {
		this.leaf = leaf;
		this.app = leaf?.app;
		this.containerEl = document.createElement('div');
		this.containerEl.className = 'workspace-leaf-content';
		this.contentEl = document.createElement('div');
		this.contentEl.className = 'view-content';
		this.containerEl.appendChild(this.contentEl);
	}

	registerEvent(_ref: any): void {
		// no-op
	}

	registerDomEvent(el: EventTarget, type: string, cb: EventListener): void {
		el.addEventListener(type, cb);
	}

	async onOpen(): Promise<void> {
		// override
	}

	async onClose(): Promise<void> {
		// override
	}
}

// ---------- Mock app factory ----------
export function createMockApp(initialFiles: Record<string, string>): any {
	augmentDom();
	const vault = new MockVault();
	const app: any = {
		commands: {},
		pluginData: {} as Record<string, any>,
		settingTabs: [] as any[],
		setting: {
			open() {},
			close() {},
			openTabById() {},
		},
		secretStorage: {
			store: new Map<string, string>(),
			getSecret(id: string) {
				return this.store.get(id) ?? null;
			},
			setSecret(id: string, secret: string) {
				this.store.set(id, secret);
			},
			listSecrets() {
				return Array.from(this.store.keys());
			},
		},
		vault,
	};
	const workspace = new MockWorkspace(app);
	app.workspace = workspace;
	for (const [path, content] of Object.entries(initialFiles)) {
		vault.seed(path, content);
	}
	const activePath = 'Notes/Project.md';
	const activeEntry = vault.files.get(activePath);
	const activeView = new MarkdownView(activeEntry?.file ?? null, activeEntry?.content ?? '');
	workspace.activeMarkdown = activeView;
	workspace.activeFile = activeEntry?.file ?? null;
	workspace.markdownLeaves.push({ app, side: 'main', view: activeView, file: activeView.file, containerEl: activeView.containerEl });
	return app;
}
