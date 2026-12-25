import { ApiMessage } from './ai';
import { t } from './i18n';
import { truncateText } from './utils';

export interface InlineCommandParsed {
	alias: string;
	instruction: string;
}

/** Разбирает строку вида «@Deep проанализируй заметку…» (алиас + инструкция). */
export function parseInlineCommand(line: string): InlineCommandParsed | null {
	const text = (line ?? '').trim();
	const match = /^@([\p{L}\p{N}_-]{1,32})(?:[:,])?\s+(.+)$/u.exec(text);
	if (!match) return null;
	const instruction = match[2].trim();
	if (!instruction) return null;
	return { alias: match[1], instruction };
}

/** Удаляет строку @-команды из текста (по индексу, иначе первую совпадающую по тексту). */
export function stripInlineCommandLine(content: string, lineIndex: number, lineText: string): string {
	const lines = (content ?? '').split(/\r?\n/);
	const target = (lineText ?? '').trim();
	let idx = -1;
	if (lineIndex >= 0 && lineIndex < lines.length && lines[lineIndex].trim() === target) idx = lineIndex;
	else if (target) idx = lines.findIndex((l) => l.trim() === target);
	if (idx >= 0) lines.splice(idx, 1);
	return lines.join('\n');
}

/**
 * Заменяет строку @-команды результатом (mode='replace') или вставляет результат под ней (mode='below').
 * Возвращает null, если строка не найдена (заметка изменилась, пока шёл запрос).
 */
export function replaceInlineLine(
	content: string,
	lineHint: number,
	lineText: string,
	replacement: string,
	mode: 'replace' | 'below',
): string | null {
	const lines = (content ?? '').split(/\r?\n/);
	const target = (lineText ?? '').trim();
	let idx = -1;
	if (lineHint >= 0 && lineHint < lines.length && lines[lineHint].trim() === target) idx = lineHint;
	else if (target) idx = lines.findIndex((l) => l.trim() === target);
	if (idx < 0) return null;
	const replLines = (replacement ?? '')
		.replace(/\r\n/g, '\n')
		.replace(/\s+$/, '')
		.split('\n');
	if (mode === 'replace') lines.splice(idx, 1, ...replLines);
	else lines.splice(idx + 1, 0, '', ...replLines);
	return lines.join('\n');
}

export interface InlineEditorCursor {
	line: number;
	ch: number;
}

export interface InlineEditorLike {
	getValue(): string;
	getLine(line: number): string;
	getCursor(side?: 'from' | 'to' | 'head' | 'anchor'): InlineEditorCursor;
	getSelection(): string;
}

export interface InlineCommandMatch {
	/** Номер строки @-команды или -1, если строка найдена только в выделении. */
	line: number;
	lineText: string;
	alias: string;
	instruction: string;
	/** Контекст для ИИ: выделение или вся заметка без строки @-команды. */
	context: string;
}

/**
 * Находит @-команду в текущей строке курсора (или в выделении) и собирает контекст:
 * выделенный текст, иначе вся заметка; строка @-команды из контекста исключается.
 */
export function extractInlineCommand(editor: InlineEditorLike): InlineCommandMatch | null {
	const cursor = editor.getCursor('head');
	let line = cursor.line;
	let lineText = editor.getLine(line);
	let parsed = parseInlineCommand(lineText);
	const selection = editor.getSelection() ?? '';
	if (!parsed && selection.trim()) {
		for (const part of selection.split(/\r?\n/)) {
			const candidate = parseInlineCommand(part);
			if (candidate) {
				parsed = candidate;
				line = -1;
				lineText = part;
				break;
			}
		}
	}
	if (!parsed) return null;
	const full = editor.getValue();
	let context: string;
	if (line >= 0) {
		if (selection.trim()) {
			const fromSelection = stripInlineCommandLine(selection, -1, lineText).trim();
			context = fromSelection || stripInlineCommandLine(full, line, lineText).trim();
		} else {
			context = stripInlineCommandLine(full, line, lineText).trim();
		}
	} else {
		context = stripInlineCommandLine(selection, -1, lineText).trim();
	}
	return { line, lineText, alias: parsed.alias, instruction: parsed.instruction, context };
}

/** Сообщения для модели: инструкция из @-строки + контекст заметки/выделения. */
export function buildInlineMessages(params: {
	alias: string;
	instruction: string;
	context: string;
	noteName: string;
	notePath: string;
	today?: string;
	maxChars?: number;
}): ApiMessage[] {
	const parts = [
		t('prompt.inline.instruction', { alias: params.alias, instruction: params.instruction.trim() }),
		t('prompt.inline.note', { name: params.noteName, path: params.notePath }),
	];
	if ((params.today ?? '').trim()) parts.push(t('prompt.inline.today', { date: params.today!.trim() }));
	const context = (params.context ?? '').trim();
	if (context) {
		const limit = Math.max(2000, params.maxChars ?? 30000);
		parts.push(`${t('prompt.inline.context')}\n"""\n${truncateText(context, limit)}\n"""`);
	} else {
		parts.push(t('prompt.inline.noContext'));
	}
	return [
		{ role: 'system', content: t('prompt.inline.system') },
		{ role: 'user', content: parts.join('\n\n') },
	];
}
