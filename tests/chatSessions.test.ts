import { afterEach, describe, expect, it } from 'vitest';
import {
	MAX_CHAT_MESSAGES,
	MAX_CHAT_SESSIONS,
	appendSessionMessage,
	chatExportFileName,
	createChatSession,
	deriveSessionTitle,
	exportSessionMarkdown,
	normalizeChatSessions,
	serializeSessions,
	sortSessionsByRecent,
	touchSession,
} from '../src/chatSessions';
import { setLocale } from '../src/i18n';

afterEach(() => setLocale('en'));

describe('chat sessions', () => {
	it('creates a session and derives a title from the first user message', () => {
		const s = createChatSession(1000, 's1');
		appendSessionMessage(s, { role: 'user', content: '  Помоги   разобрать заметку о встрече и задачах  ' }, 1100);
		expect(s.title).toBe('Помоги разобрать заметку о встрече и задачах');
		expect(s.updatedAt).toBe(1100);
		expect(deriveSessionTitle([{ role: 'user', content: 'x'.repeat(60) }])).toContain('…');
	});

	it('trims messages and touches timestamps', () => {
		const s = createChatSession(1, 's2');
		for (let i = 0; i < MAX_CHAT_MESSAGES + 5; i++) {
			appendSessionMessage(s, { role: i % 2 === 0 ? 'user' : 'assistant', content: `m${i}` }, 10 + i);
		}
		expect(s.messages.length).toBe(MAX_CHAT_MESSAGES);
		expect(s.messages[0].content).toBe('m5');
		expect(s.messages[s.messages.length - 1].content).toBe(`m${MAX_CHAT_MESSAGES + 4}`);
		touchSession(s, 500);
		expect(s.updatedAt).toBe(500);
	});

	it('normalizes stored sessions: dedupes ids, sorts by recent, limits count', () => {
		const raw = [];
		for (let i = 0; i < MAX_CHAT_SESSIONS + 3; i++) {
			raw.push({ id: `id-${i}`, title: `t${i}`, createdAt: i, updatedAt: i, messages: [{ role: 'user', content: `q${i}` }] });
		}
		raw.push({ id: 'id-0', title: 'dup', updatedAt: 999, messages: [] });
		const sessions = normalizeChatSessions(raw);
		expect(sessions.length).toBe(MAX_CHAT_SESSIONS);
		expect(sessions[0].id).toBe(`id-${MAX_CHAT_SESSIONS + 2}`);
		expect(new Set(sessions.map((s) => s.id)).size).toBe(sessions.length);
		expect(normalizeChatSessions(null)).toEqual([]);
		expect(sortSessionsByRecent([{ ...createChatSession(1, 'a') }, { ...createChatSession(3, 'b') }])[0].id).toBe('b');
	});

	it('serializes without error messages and keeps sources', () => {
		const s = createChatSession(1, 's3');
		s.title = 'Title';
		s.messages = [
			{ role: 'user', content: 'hello' },
			{ role: 'assistant', content: 'oops', error: true },
			{ role: 'assistant', content: 'answer', sources: ['folder/note'] },
		];
		const [serialized] = serializeSessions([s]);
		expect(serialized.messages.length).toBe(2);
		expect(serialized.messages[1].sources).toEqual(['folder/note']);
		expect(serialized.messages.some((m) => m.error)).toBe(false);
	});

	it('exports session markdown with sources and safe filename', () => {
		setLocale('en');
		const s = createChatSession(1, 's4');
		s.title = 'Meeting';
		s.updatedAt = new Date(2026, 11, 25, 12, 30, 0).getTime();
		s.messages = [
			{ role: 'user', content: 'Summarize' },
			{ role: 'assistant', content: '**Done**', sources: ['Projects/Plan', 'Note'] },
			{ role: 'assistant', content: 'error', error: true },
		];
		const md = exportSessionMarkdown(s);
		expect(md).toContain('# Meeting');
		expect(md).toContain('Date: 25.12.2026 12:30');
		expect(md).toContain('### You');
		expect(md).toContain('### AI');
		expect(md).toContain('**Done**');
		expect(md).toContain('[[Projects/Plan|Plan]], [[Note]]');
		expect(md).not.toContain('error');
		expect(chatExportFileName(s)).toBe('AI Chat 25.12.2026 12-30');
	});
});
