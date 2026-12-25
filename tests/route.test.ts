import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import { buildRouteMessages, parseRoutePlan } from '../src/route';

beforeEach(() => setLocale('en'));
afterEach(() => setLocale('en'));

describe('route plan parser', () => {
	const existing = ['Notes/Project', 'Archive/Old'];

	it('parses append and create items, strips markdown fences and canonicalizes paths', () => {
		const raw = '```json\n' + JSON.stringify({
			items: [
				{ action: 'append', path: 'notes/project.md', content: '- [ ] Обсудить поставку', reason: 'Проект' },
				{ action: 'create', path: 'Projects/Risk Log', content: '## Риски\n- Срыв срока', reason: 'Новая тема' },
			],
		}) + '\n```';
		const items = parseRoutePlan(raw, existing);
		expect(items).toHaveLength(2);
		expect(items[0]).toEqual({
			action: 'append',
			path: 'Notes/Project',
			content: '- [ ] Обсудить поставку',
			reason: 'Проект',
		});
		expect(items[1]).toMatchObject({ action: 'create', path: 'Projects/Risk Log' });
	});

	it('drops append items not present in the candidate list and unsafe create paths', () => {
		const raw = JSON.stringify({
			items: [
				{ action: 'append', path: 'Unknown/Note', content: 'x', reason: '' },
				{ action: 'create', path: '../Evil', content: 'x', reason: '' },
				{ action: 'create', path: '.', content: 'x', reason: '' },
				{ action: 'create', path: 'Archive/Old', content: 'y', reason: 'duplicate of existing' },
			],
		});
		const items = parseRoutePlan(raw, existing);
		expect(items).toEqual([
			{ action: 'append', path: 'Archive/Old', content: 'y', reason: 'duplicate of existing' },
		]);
	});

	it('filters invalid entries, duplicates, empty content and caps at five items', () => {
		const raw = JSON.stringify({
			items: [
				null,
				{ action: 'move', path: 'Notes/Project', content: 'x' },
				{ action: 'append', path: 'Notes/Project', content: '   ' },
				{ action: 'append', path: 'Notes/Project', content: 'one' },
				{ action: 'append', path: 'notes/project.md', content: 'dup' },
				{ action: 'create', path: 'New 1', content: 'a' },
				{ action: 'create', path: 'New 2', content: 'b' },
				{ action: 'create', path: 'New 3', content: 'c' },
				{ action: 'create', path: 'New 4', content: 'd' },
				{ action: 'create', path: 'New 5', content: 'e' },
			],
		});
		const items = parseRoutePlan(raw, existing);
		expect(items).toHaveLength(5);
		expect(items.map((x) => x.content)).toEqual(['one', 'a', 'b', 'c', 'd']);
	});

	it('throws localized error on non-JSON answers or missing items array', () => {
		expect(() => parseRoutePlan('not json', existing)).toThrow(/JSON/i);
		expect(() => parseRoutePlan('{"foo":1}', existing)).toThrow(/JSON/i);
	});

	it('builds messages with source text and candidate excerpts', () => {
		const messages = buildRouteMessages('Поставка сорвана, нужно уведомить клиента.', [
			{ path: 'Notes/Project', title: 'Project', excerpt: 'Проект Альфа: сроки и риски.' },
		]);
		expect(messages[0].role).toBe('system');
		expect(String(messages[0].content)).toContain('"items"');
		const user = String(messages[1].content);
		expect(user).toContain('Поставка сорвана');
		expect(user).toContain('Notes/Project');
		expect(user).toContain('Проект Альфа');

		const empty = buildRouteMessages('Идея', []);
		expect(String(empty[1].content)).toContain('No suitable existing notes');
	});
});
