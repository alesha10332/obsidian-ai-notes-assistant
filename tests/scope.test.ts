import { describe, expect, it } from 'vitest';
import {
	extractFrontmatterTags,
	extractInlineTags,
	parseScopeQuery,
	resolveChatScope,
} from '../src/scope';

function makeScopeApp(files: Array<{ path: string; content: string }>) {
	const map = new Map(files.map((f) => [f.path, f.content]));
	const markdownFiles = files.map((f) => {
		const name = f.path.split('/').pop() ?? f.path;
		const basename = name.replace(/\.md$/i, '');
		return { path: f.path, basename, extension: 'md', stat: { mtime: 1, ctime: 1, size: f.content.length } };
	});
	const app = {
		vault: {
			getMarkdownFiles: () => markdownFiles,
			cachedRead: async (file: { path: string }) => map.get(file.path) ?? '',
		},
	};
	return app as never;
}

describe('chat scope', () => {
	it('parses all scope syntaxes', () => {
		expect(parseScopeQuery('')).toEqual({ kind: 'all', value: '' });
		expect(parseScopeQuery('   ')).toEqual({ kind: 'all', value: '' });
		expect(parseScopeQuery('Projects/')).toEqual({ kind: 'folder', value: 'Projects' });
		expect(parseScopeQuery('/SOP/Daily/')).toEqual({ kind: 'folder', value: 'SOP/Daily' });
		expect(parseScopeQuery('SOP\\Daily')).toEqual({ kind: 'folder', value: 'SOP/Daily' });
		expect(parseScopeQuery('#Vampires')).toEqual({ kind: 'tag', value: 'vampires' });
		expect(parseScopeQuery('##project/sub')).toEqual({ kind: 'tag', value: 'project/sub' });
		expect(parseScopeQuery('@Vampires')).toEqual({ kind: 'note', value: 'Vampires' });
		expect(parseScopeQuery('[[Notes/Project]]')).toEqual({ kind: 'note', value: 'Notes/Project' });
		expect(parseScopeQuery('@Notes/Project.md')).toEqual({ kind: 'note', value: 'Notes/Project' });
		expect(parseScopeQuery('#')).toEqual({ kind: 'all', value: '' });
	});

	it('extracts inline tags and frontmatter tags', () => {
		expect(extractInlineTags('Текст #Vampires и #project/sub, но не # Heading и не word#hash')).toEqual([
			'vampires',
			'project/sub',
		]);
		expect(extractFrontmatterTags('---\ntags: [Alpha, project/sub]\n---\nbody')).toEqual(['alpha', 'project/sub']);
		expect(extractFrontmatterTags('---\ntags: solo\n---\nbody')).toEqual(['solo']);
		expect(extractFrontmatterTags('no frontmatter')).toEqual([]);
	});

	it('filters vault notes by folder', async () => {
		const app = makeScopeApp([
			{ path: 'SOP/Приёмка.md', content: 'x' },
			{ path: 'SOP/Sub/Инвентаризация.md', content: 'x' },
			{ path: 'Notes/Project.md', content: 'x' },
		]);
		const res = await resolveChatScope(app, 'SOP/');
		expect(res.kind).toBe('folder');
		expect(res.matched).toBe(2);
		expect(res.empty).toBe(false);
		expect(res.filter?.('SOP/Приёмка.md')).toBe(true);
		expect(res.filter?.('SOP/Sub/Инвентаризация.md')).toBe(true);
		expect(res.filter?.('Notes/Project.md')).toBe(false);

		const missing = await resolveChatScope(app, 'Nope/');
		expect(missing.empty).toBe(true);
		expect(missing.filter?.('SOP/Приёмка.md')).toBe(false);
	});

	it('filters by note via @name or [[path]]', async () => {
		const app = makeScopeApp([
			{ path: 'Notes/Project.md', content: 'x' },
			{ path: 'Archive/Old.md', content: 'x' },
			{ path: 'Archive/Project.md', content: 'x' },
		]);
		const byName = await resolveChatScope(app, '@Project');
		expect(byName.matched).toBe(2);
		expect(byName.filter?.('Notes/Project.md')).toBe(true);
		expect(byName.filter?.('Archive/Project.md')).toBe(true);
		expect(byName.filter?.('Archive/Old.md')).toBe(false);

		const byPath = await resolveChatScope(app, '@Archive/Old');
		expect(byPath.matched).toBe(1);
		expect(byPath.filter?.('Archive/Old.md')).toBe(true);
		expect(byPath.filter?.('Notes/Project.md')).toBe(false);

		const none = await resolveChatScope(app, '@Missing');
		expect(none.empty).toBe(true);
		expect(none.matched).toBe(0);
	});

	it('filters by inline and frontmatter tags (including subtags)', async () => {
		const app = makeScopeApp([
			{ path: 'a.md', content: 'Про вампиров #Vampires' },
			{ path: 'b.md', content: '---\ntags: [project/sub]\n---\nТекст' },
			{ path: 'c.md', content: 'Без тегов' },
		]);
		const inline = await resolveChatScope(app, '#vampires');
		expect(inline.matched).toBe(1);
		expect(inline.filter?.('a.md')).toBe(true);
		expect(inline.filter?.('b.md')).toBe(false);

		const parent = await resolveChatScope(app, '#project');
		expect(parent.matched).toBe(1);
		expect(parent.filter?.('b.md')).toBe(true);

		const none = await resolveChatScope(app, '#missing');
		expect(none.empty).toBe(true);
		expect(none.filter?.('a.md')).toBe(false);
	});

	it('returns no filter for the whole vault', async () => {
		const app = makeScopeApp([{ path: 'a.md', content: 'x' }]);
		const all = await resolveChatScope(app, '');
		expect(all.kind).toBe('all');
		expect(all.filter).toBeUndefined();
		expect(all.matched).toBe(1);
	});
});
