import { describe, expect, it } from 'vitest';
import { TFile } from 'obsidian';
import { insertBlockIntoNote } from '../src/insert';

function makeFile(path = 'note.md'): TFile {
	return Object.assign(Object.create(TFile.prototype), {
		path,
		basename: path.replace(/\.md$/, '').split('/').pop(),
		extension: 'md',
		stat: { mtime: 0, size: 0, ctime: 0 },
		parent: { path: '/' },
	}) as TFile;
}

function makeContext(options: { active: boolean; initial?: string }) {
	let content = options.initial ?? '';
	let editorCalls = 0;
	let vaultProcessCalls = 0;
	const file = makeFile('note.md');
	const activeView = options.active
		? {
				file,
				editor: {
					getValue: () => content,
					offsetToPos: (offset: number) => ({ offset }),
					replaceRange: (text: string, from: { offset: number }, to: { offset: number }) => {
						editorCalls++;
						content = content.slice(0, from.offset) + text + content.slice(to.offset);
					},
				},
			}
		: null;
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => (path === 'note.md' ? file : null),
			process: async (_file: TFile, fn: (data: string) => string) => {
				vaultProcessCalls++;
				content = fn(content);
				return content;
			},
		},
		workspace: {
			getActiveViewOfType: () => activeView,
		},
	};
	return {
		app: app as never,
		file,
		getContent: () => content,
		getEditorCalls: () => editorCalls,
		getVaultProcessCalls: () => vaultProcessCalls,
	};
}

describe('insertBlockIntoNote', () => {
	it('uses vault.process for a background note', async () => {
		const ctx = makeContext({ active: false, initial: '# Note\n\nOld text\n' });
		const mode = await insertBlockIntoNote(ctx.app, ctx.file, '## Block\n\n- [ ] A');
		expect(mode).toBe('vault');
		expect(ctx.getVaultProcessCalls()).toBe(1);
		expect(ctx.getEditorCalls()).toBe(0);
		expect(ctx.getContent()).toBe('# Note\n\nOld text\n\n## Block\n\n- [ ] A\n');
	});

	it('uses the Editor API (replaceRange) for the active note', async () => {
		const ctx = makeContext({ active: true, initial: 'Body\n\n' });
		const mode = await insertBlockIntoNote(ctx.app, ctx.file, '## Block');
		expect(mode).toBe('editor');
		expect(ctx.getEditorCalls()).toBe(1);
		expect(ctx.getVaultProcessCalls()).toBe(0);
		expect(ctx.getContent()).toBe('Body\n\n## Block\n');
	});

	it('appends without extra blank lines into an empty active note', async () => {
		const ctx = makeContext({ active: true, initial: '' });
		await insertBlockIntoNote(ctx.app, ctx.file, '## Block');
		expect(ctx.getContent()).toBe('## Block\n');
	});

	it('throws when the note no longer exists', async () => {
		const ctx = makeContext({ active: false });
		const missing = makeFile('missing.md');
		await expect(insertBlockIntoNote(ctx.app, missing, 'x')).rejects.toThrow();
	});
});
