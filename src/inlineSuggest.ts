import { App, Editor, EditorPosition, EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo, TFile } from 'obsidian';
import type AiNotesPlugin from './main';
import { ModelProfile } from './types';
import { suggestProfileAliases } from './profiles';

/** Автодополнение алиасов профилей после @ в начале строки заметки. */
export class InlineProfileSuggest extends EditorSuggest<ModelProfile> {
	private plugin: AiNotesPlugin;

	constructor(app: App, plugin: AiNotesPlugin) {
		super(app);
		this.plugin = plugin;
		this.limit = 20;
	}

	override onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
		const before = editor.getLine(cursor.line).slice(0, cursor.ch);
		const match = /^(\s*)@([\p{L}\p{N}_-]*)$/u.exec(before);
		if (!match) return null;
		const atIndex = match[1].length;
		return {
			start: { line: cursor.line, ch: atIndex },
			end: cursor,
			query: match[2],
		};
	}

	override getSuggestions(context: EditorSuggestContext): ModelProfile[] {
		return suggestProfileAliases(this.plugin.settings.profiles, context.query);
	}

	override renderSuggestion(profile: ModelProfile, el: HTMLElement): void {
		el.createDiv({ cls: 'ai-notes-suggest-title', text: `@${profile.alias}` });
		el.createDiv({
			cls: 'ai-notes-suggest-path',
			text: `${profile.provider === 'gigachat' ? 'GigaChat' : 'OpenAI-compatible'} · ${profile.model || '—'}`,
		});
	}

	override selectSuggestion(profile: ModelProfile, _evt: MouseEvent | KeyboardEvent): void {
		const context = this.context;
		if (!context) return;
		const text = `@${profile.alias} `;
		context.editor.replaceRange(text, context.start, context.end);
		context.editor.setCursor({ line: context.start.line, ch: context.start.ch + text.length });
		this.close();
	}
}
