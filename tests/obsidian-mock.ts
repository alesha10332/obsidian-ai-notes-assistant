import { vi } from 'vitest';

/** Минимальный мок Obsidian для unit-тестов. */
export const requestUrl = vi.fn();

export class TFile {
	path: string;
	basename: string;
	extension: string;
	stat: { mtime: number; size: number };
	parent: { path: string } | null;

	constructor(path: string, mtime = 0, size = 0) {
		this.path = path;
		const name = path.split('/').pop() ?? path;
		const dot = name.lastIndexOf('.');
		this.basename = dot > 0 ? name.slice(0, dot) : name;
		this.extension = dot > 0 ? name.slice(dot + 1) : '';
		this.stat = { mtime, size };
		const parts = path.split('/');
		parts.pop();
		this.parent = parts.length ? { path: parts.join('/') } : { path: '/' };
	}
}

export class MarkdownView {
	file: TFile | null = null;
	editor = {
		selection: '',
		getSelection: () => this.editor.selection,
	};
}

export function normalizePath(path: string): string {
	return path.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
}

/** Язык Obsidian для detectLocale (в тестах всегда английский). */
export function getLanguage(): string {
	return 'en';
}
