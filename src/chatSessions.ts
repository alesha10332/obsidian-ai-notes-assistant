import { ChatMessage } from './types';
import { t } from './i18n';
import { formatNow, sanitizeNoteParts, wikiLinkForPath } from './utils';

export interface ChatSession {
	id: string;
	title: string;
	createdAt: number;
	updatedAt: number;
	messages: ChatMessage[];
}

export const MAX_CHAT_SESSIONS = 20;
export const MAX_CHAT_MESSAGES = 40;

function makeId(now: number): string {
	return `chat-${now}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createChatSession(now: number = Date.now(), id?: string): ChatSession {
	return {
		id: id ?? makeId(now),
		title: '',
		createdAt: now,
		updatedAt: now,
		messages: [],
	};
}

export function normalizeChatMessages(raw: unknown): ChatMessage[] {
	if (!Array.isArray(raw)) return [];
	const out: ChatMessage[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const obj = item as Record<string, unknown>;
		if (obj.role !== 'user' && obj.role !== 'assistant') continue;
		if (typeof obj.content !== 'string' || obj.content.length === 0) continue;
		const msg: ChatMessage = { role: obj.role, content: obj.content };
		if (Array.isArray(obj.sources)) {
			msg.sources = obj.sources.filter((s): s is string => typeof s === 'string');
		}
		if (obj.error === true) msg.error = true;
		out.push(msg);
	}
	return out.slice(-MAX_CHAT_MESSAGES);
}

export function normalizeChatSessions(raw: unknown): ChatSession[] {
	if (!Array.isArray(raw)) return [];
	const out: ChatSession[] = [];
	const seen = new Set<string>();
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const obj = item as Record<string, unknown>;
		if (typeof obj.id !== 'string' || !obj.id || seen.has(obj.id)) continue;
		seen.add(obj.id);
		const createdAt = typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : Date.now();
		const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : createdAt;
		out.push({
			id: obj.id,
			title: typeof obj.title === 'string' ? obj.title : '',
			createdAt,
			updatedAt,
			messages: normalizeChatMessages(obj.messages),
		});
	}
	return sortSessionsByRecent(out).slice(0, MAX_CHAT_SESSIONS);
}

/** Извлекает короткий заголовок сессии из первого сообщения пользователя. */
export function deriveSessionTitle(messages: ChatMessage[]): string {
	const first = messages.find((m) => m.role === 'user' && m.content.trim());
	if (!first) return '';
	const clean = first.content.replace(/\s+/g, ' ').trim();
	return clean.length > 44 ? `${clean.slice(0, 43).trimEnd()}…` : clean;
}

export function touchSession(session: ChatSession, now: number = Date.now()): void {
	session.updatedAt = now;
	if (!session.title) {
		const derived = deriveSessionTitle(session.messages);
		if (derived) session.title = derived;
	}
}

export function appendSessionMessage(session: ChatSession, msg: ChatMessage, now: number = Date.now()): void {
	session.messages.push(msg);
	if (session.messages.length > MAX_CHAT_MESSAGES) {
		session.messages.splice(0, session.messages.length - MAX_CHAT_MESSAGES);
	}
	touchSession(session, now);
}

export function sortSessionsByRecent(sessions: ChatSession[]): ChatSession[] {
	return sessions.slice().sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Сериализация для data.json: без сообщений об ошибках. */
export function serializeSessions(sessions: ChatSession[]): ChatSession[] {
	return sessions.slice(0, MAX_CHAT_SESSIONS).map((s) => ({
		id: s.id,
		title: s.title,
		createdAt: s.createdAt,
		updatedAt: s.updatedAt,
		messages: s.messages
			.filter((m) => !m.error && m.content.trim().length > 0)
			.map((m) => {
				const out: ChatMessage = { role: m.role, content: m.content };
				if (m.sources && m.sources.length > 0) out.sources = [...m.sources];
				return out;
			}),
	}));
}

/** Markdown-экспорт диалога (для заметки). */
export function exportSessionMarkdown(session: ChatSession): string {
	const title = session.title.trim() || t('chat.export.defaultTitle');
	const lines: string[] = [
		`# ${title}`,
		'',
		`${t('chat.export.date')}: ${formatNow(new Date(session.updatedAt))}`,
		'',
	];
	for (const msg of session.messages) {
		if (msg.error) continue;
		const role = msg.role === 'user' ? t('chat.export.user') : t('chat.export.assistant');
		lines.push(`### ${role}`, '', msg.content.trim(), '');
		if (msg.role === 'assistant' && msg.sources && msg.sources.length > 0) {
			lines.push(`${t('chat.sourcesPrefix')}${msg.sources.map((p) => wikiLinkForPath(p)).join(', ')}`, '');
		}
	}
	return `${lines.join('\n').trim()}\n`;
}

export function chatExportFileName(session: ChatSession): string {
	const stamp = formatNow(new Date(session.updatedAt)).replace(':', '-');
	const name = t('chat.export.fileName', { date: stamp });
	try {
		return sanitizeNoteParts(name).join(' ');
	} catch {
		return `AI Chat ${stamp}`;
	}
}
