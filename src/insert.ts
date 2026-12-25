import { App, MarkdownView, TFile } from 'obsidian';
import { appendToNote } from './utils';
import { t } from './i18n';

/**
 * Вставляет блок в заметку:
 * - если заметка активна и открыта в редакторе — через Editor API (Undo, курсор, фолды);
 * - иначе — атомарно через Vault.process.
 */
export async function insertBlockIntoNote(app: App, file: TFile, block: string): Promise<'editor' | 'vault'> {
	const fresh = app.vault.getAbstractFileByPath(file.path);
	if (!(fresh instanceof TFile)) throw new Error(t('modal.error.noteGone', { path: file.path }));
	const activeView = app.workspace.getActiveViewOfType(MarkdownView);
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
		const trailing = (current.match(/\s*$/) ?? [''])[0];
		const base = current.slice(0, current.length - trailing.length);
		const insertion = `${base.length > 0 ? '\n\n' : ''}${block}\n`;
		const from = editor.offsetToPos(base.length);
		const to = editor.offsetToPos(current.length);
		editor.replaceRange(insertion, from, to);
		return 'editor';
	}
	await app.vault.process(fresh, (data) => appendToNote(data, block));
	return 'vault';
}
