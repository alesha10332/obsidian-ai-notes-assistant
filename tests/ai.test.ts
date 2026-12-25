import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import {
	AiApiError,
	AiCancelledError,
	AiResponseError,
	AiTimeoutError,
	buildChatMessages,
	buildGenerationMessages,
	chatCompletion,
	checkApiConnection,
	clearGigaChatTokenCache,
	extractDeltaContent,
	extractResponseContent,
	fetchModels,
	isLocalUrl,
	normalizeBaseUrl,
} from '../src/ai';
import type { ApiContentPart } from '../src/ai';
import { setLocale } from '../src/i18n';
import type { AiConfig } from '../src/types';

const mockRequest = vi.mocked(requestUrl as unknown as ReturnType<typeof vi.fn>);
const originalFetch = globalThis.fetch;

function config(overrides: Partial<AiConfig> = {}): AiConfig {
	return {
		baseUrl: 'https://api.example.com/v1/',
		apiKey: 'sk-test',
		model: 'test-model',
		temperature: 0.4,
		sendTemperature: true,
		maxTokens: 0,
		streaming: true,
		timeoutSec: 120,
		...overrides,
	};
}

beforeEach(() => {
	setLocale('en');
	mockRequest.mockReset();
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
	if (originalFetch) globalThis.fetch = originalFetch;
});

describe('normalizeBaseUrl', () => {
	it('strips whitespace and trailing slashes', () => {
		expect(normalizeBaseUrl(' https://api.example.com/v1/// ')).toBe('https://api.example.com/v1');
	});
});

describe('message builders', () => {
	it('builds generation messages for presets and custom instruction', () => {
		const preset = buildGenerationMessages('checklist', 'Buy milk', 'Be brief');
		expect(preset[0].role).toBe('system');
		expect(preset[1].content).toContain('Format: Checklist.');
		expect(preset[1].content).toContain('Be brief');
		expect(preset[1].content).toContain('Buy milk');

		const custom = buildGenerationMessages('custom', 'Source', 'Make a table');
		expect(custom[1].content).toContain('Make a table');
		expect(custom[1].content).toContain('Source');
	});

	it('builds chat messages with context, filters errors and trims old history', () => {
		const messages = buildChatMessages({
			history: [
				{ role: 'user', content: 'old question' },
				{ role: 'assistant', content: 'old answer' },
				{ role: 'assistant', content: 'error message', error: true },
				{ role: 'user', content: 'recent question' },
				{ role: 'assistant', content: 'recent answer' },
			],
			userText: 'new question',
			contextBlock: '### Note "A"\n\ncontent',
			historyBudgetChars: 20,
		});
		expect(messages[0].role).toBe('system');
		expect(messages[0].content).toContain('### Note "A"');
		expect(messages[messages.length - 1]).toEqual({ role: 'user', content: 'new question' });
		expect(messages.some((m) => m.content === 'old question')).toBe(false);
		expect(messages.some((m) => m.content === 'error message')).toBe(false);
		expect(messages.some((m) => m.content === 'recent answer')).toBe(true);
	});
});

describe('response parsers', () => {
	it('extracts string and array content', () => {
		expect(extractResponseContent({ choices: [{ message: { content: ' hello ' } }] })).toBe('hello');
		expect(
			extractResponseContent({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { text: 'b' }] } }] }),
		).toBe('ab');
	});
	it('throws AiResponseError on refusal', () => {
		expect(() => extractResponseContent({ choices: [{ message: { refusal: 'no' } }] })).toThrow(AiResponseError);
	});
	it('extracts delta content and stream errors', () => {
		expect(extractDeltaContent({ choices: [{ delta: { content: 'Hi' } }] })).toBe('Hi');
		expect(extractDeltaContent({ choices: [{ delta: {} }] })).toBe('');
		expect(() => extractDeltaContent({ error: { message: 'boom' } })).toThrow(AiResponseError);
	});
});

describe('chatCompletion via requestUrl (non-streaming)', () => {
	it('sends model, optional temperature/max_tokens and returns content', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({
			status: 200,
			json: { choices: [{ message: { content: 'ok' } }] },
			text: '',
		});
		const result = await chatCompletion(config({ maxTokens: 100 }), [{ role: 'user', content: 'hi' }]);
		expect(result).toBe('ok');
		const arg = mockRequest.mock.calls[0][0] as { url: string; headers: Record<string, string>; body: string };
		expect(arg.url).toBe('https://api.example.com/v1/chat/completions');
		expect(arg.headers.Authorization).toBe('Bearer sk-test');
		const body = JSON.parse(arg.body);
		expect(body).toMatchObject({ model: 'test-model', temperature: 0.4, max_tokens: 100, stream: false });
	});

	it('omits temperature and max_tokens when disabled', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({ status: 200, json: { choices: [{ message: { content: 'ok' } }] }, text: '' });
		await chatCompletion(config({ sendTemperature: false, maxTokens: 0, model: '' }), [{ role: 'user', content: 'hi' }]);
		const arg = mockRequest.mock.calls[0][0] as { body: string };
		const body = JSON.parse(arg.body);
		expect('temperature' in body).toBe(false);
		expect('max_tokens' in body).toBe(false);
		expect('model' in body).toBe(false);
	});

	it('maps HTTP errors with hints', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({
			status: 401,
			json: { error: { message: 'Invalid API key' } },
			text: '',
		});
		await expect(chatCompletion(config(), [{ role: 'user', content: 'hi' }])).rejects.toThrow(/401.*Invalid API key.*API key/i);
		await expect(chatCompletion(config(), [{ role: 'user', content: 'hi' }])).rejects.toBeInstanceOf(AiApiError);
	});

	it('cancels via AbortSignal', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockImplementation(() => new Promise(() => undefined));
		const controller = new AbortController();
		const p = chatCompletion(config(), [{ role: 'user', content: 'hi' }], { signal: controller.signal });
		controller.abort();
		await expect(p).rejects.toBeInstanceOf(AiCancelledError);
	});

	it('times out', async () => {
		vi.useFakeTimers();
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockImplementation(() => new Promise(() => undefined));
		const p = chatCompletion(config({ timeoutSec: 5 }), [{ role: 'user', content: 'hi' }]);
		const assertion = expect(p).rejects.toBeInstanceOf(AiTimeoutError);
		await vi.advanceTimersByTimeAsync(5000);
		await assertion;
	});
});

describe('chatCompletion with fetch + SSE streaming', () => {
	function sseResponse(parts: string[]): Response {
		const encoder = new TextEncoder();
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				for (const part of parts) controller.enqueue(encoder.encode(part));
				controller.close();
			},
		});
		return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
	}

	it('streams deltas through onDelta', async () => {
		const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
			sseResponse([
				'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
				'data: {"choices":[{"delta":{"content":"lo"}}]}\n\n',
				'data: [DONE]\n\n',
			]),
		);
		vi.stubGlobal('fetch', fetchMock);
		const deltas: string[] = [];
		const fulls: string[] = [];
		const result = await chatCompletion(config(), [{ role: 'user', content: 'hi' }], {
			onDelta: (d, f) => {
				deltas.push(d);
				fulls.push(f);
			},
		});
		expect(result).toBe('Hello');
		expect(deltas).toEqual(['Hel', 'lo']);
		expect(fulls).toEqual(['Hel', 'Hello']);
		const init = fetchMock.mock.calls[0][1] as RequestInit;
		expect(JSON.parse(String(init.body)).stream).toBe(true);
	});

	it('falls back to requestUrl when fetch fails with a network/CORS error', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
		mockRequest.mockResolvedValue({ status: 200, json: { choices: [{ message: { content: 'fallback' } }] }, text: '' });
		const onDelta = vi.fn();
		const result = await chatCompletion(config(), [{ role: 'user', content: 'hi' }], { onDelta });
		expect(result).toBe('fallback');
		expect(mockRequest).toHaveBeenCalledTimes(1);
		expect(onDelta).toHaveBeenCalledWith('fallback', 'fallback');
	});

	it('aborts a fetch stream via AbortSignal', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				(_url: string, init: RequestInit) =>
					new Promise((_resolve, reject) => {
						init.signal?.addEventListener('abort', () => {
							const err = new Error('aborted');
							err.name = 'AbortError';
							reject(err);
						});
					}),
			),
		);
		const controller = new AbortController();
		const p = chatCompletion(config(), [{ role: 'user', content: 'hi' }], { signal: controller.signal });
		controller.abort();
		await expect(p).rejects.toBeInstanceOf(AiCancelledError);
	});
});

describe('strict local mode and model discovery', () => {
	afterEach(() => clearGigaChatTokenCache());

	it('recognizes only loopback hosts as local', () => {
		expect(isLocalUrl('http://localhost:11434/v1')).toBe(true);
		expect(isLocalUrl('http://127.0.0.1:8765/v1')).toBe(true);
		expect(isLocalUrl('http://[::1]:1234/v1')).toBe(true);
		expect(isLocalUrl('https://api.openai.com/v1')).toBe(false);
		expect(isLocalUrl('https://localhost.evil.com/v1')).toBe(false);
		expect(isLocalUrl('not a url')).toBe(false);
	});

	it('blocks non-local requests before any network call when localOnly is on', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockReset();
		await expect(
			chatCompletion(config({ baseUrl: 'https://api.example.com/v1', localOnly: true }), [
				{ role: 'user', content: 'hi' },
			]),
		).rejects.toThrow(/Strict local mode/i);
		expect(mockRequest).not.toHaveBeenCalled();
		await expect(
			fetchModels({ baseUrl: 'https://api.example.com/v1', apiKey: 'k', localOnly: true }),
		).rejects.toThrow(/Strict local mode/i);
		expect(mockRequest).not.toHaveBeenCalled();
		// Even with a loopback chat URL, GigaChat OAuth (external) must be blocked in strict local mode.
		await expect(
			chatCompletion(
				config({
					provider: 'gigachat',
					baseUrl: 'http://127.0.0.1:8765/v1',
					apiKey: 'k',
					localOnly: true,
				}),
				[{ role: 'user', content: 'hi' }],
			),
		).rejects.toThrow(/Strict local mode/i);
		expect(mockRequest).not.toHaveBeenCalled();
	});

	it('allows loopback requests when localOnly is on', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({ status: 200, json: { choices: [{ message: { content: 'local ok' } }] }, text: '' });
		const result = await chatCompletion(config({ baseUrl: 'http://127.0.0.1:8765/v1', localOnly: true }), [
			{ role: 'user', content: 'hi' },
		]);
		expect(result).toBe('local ok');
		expect(mockRequest).toHaveBeenCalledTimes(1);
	});

	it('fetches, deduplicates and sorts model ids; checkApiConnection reports count', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({
			status: 200,
			json: {
				data: [
					{ id: 'qwen2.5' },
					{ id: 'llama3' },
					{ id: 'qwen2.5' },
					{ name: 'phi3' },
					{ model: 'gemma' },
					'string-model',
					{ id: '' },
				],
			},
			text: '',
		});
		const models = await fetchModels({ baseUrl: 'http://localhost:11434/v1/', apiKey: '' });
		expect(models).toEqual(['gemma', 'llama3', 'phi3', 'qwen2.5', 'string-model']);
		const arg = mockRequest.mock.calls[0][0] as { url: string; method: string };
		expect(arg.url).toBe('http://localhost:11434/v1/models');
		expect(arg.method).toBe('GET');

		const status = await checkApiConnection({ baseUrl: 'http://localhost:11434/v1', apiKey: '' });
		expect(status).toContain('5');
	});

	it('maps model-list errors with details', async () => {
		vi.stubGlobal('fetch', undefined);
		mockRequest.mockResolvedValue({
			status: 401,
			json: { error: { message: 'bad key' } },
			text: '',
		});
		await expect(fetchModels({ baseUrl: 'https://api.example.com/v1', apiKey: 'k' })).rejects.toThrow(/401.*bad key/i);
	});
});

describe('GigaChat OAuth flow', () => {
	it('exchanges the authorization key for an access token and reuses it', async () => {
		vi.stubGlobal('fetch', undefined);
		clearGigaChatTokenCache();
		const calls: Array<{ url: string; headers: Record<string, string>; body?: string }> = [];
		mockRequest.mockImplementation(async (arg: { url: string; headers: Record<string, string>; body?: string }) => {
			calls.push(arg);
			if (arg.url.includes('/oauth')) {
				return { status: 200, json: { access_token: 'tok-123', expires_at: Date.now() + 3600_000 }, text: '' };
			}
			return { status: 200, json: { choices: [{ message: { content: 'giga ok' } }] }, text: '' };
		});
		const gigaConfig = config({
			provider: 'gigachat',
			baseUrl: 'https://gigachat.devices.sberbank.ru/api/v1',
			apiKey: 'base64-auth-key',
		});
		const first = await chatCompletion(gigaConfig, [{ role: 'user', content: 'hi' }]);
		expect(first).toBe('giga ok');
		expect(calls[0].url).toBe('https://ngw.devices.sberbank.ru:9443/api/v2/oauth');
		expect(calls[0].headers.Authorization).toBe('Basic base64-auth-key');
		expect(calls[0].headers.RqUID).toBeTruthy();
		expect(calls[0].body).toContain('scope=GIGACHAT_API_PERS');
		expect(calls[1].url).toContain('/api/v1/chat/completions');
		expect(calls[1].headers.Authorization).toBe('Bearer tok-123');

		const second = await chatCompletion(gigaConfig, [{ role: 'user', content: 'again' }]);
		expect(second).toBe('giga ok');
		expect(calls.filter((c) => c.url.includes('/oauth'))).toHaveLength(1);
		expect(calls[2].headers.Authorization).toBe('Bearer tok-123');
	});

	it('reports authorization failures clearly', async () => {
		vi.stubGlobal('fetch', undefined);
		clearGigaChatTokenCache();
		mockRequest.mockResolvedValue({ status: 401, json: { message: 'invalid credentials' }, text: '' });
		await expect(
			chatCompletion(
				config({ provider: 'gigachat', baseUrl: 'https://gigachat.devices.sberbank.ru/api/v1', apiKey: 'bad' }),
				[{ role: 'user', content: 'hi' }],
			),
		).rejects.toThrow(/GigaChat authorization failed.*invalid credentials/i);
	});
});

describe('images and generation options', () => {
	it('adds source note link, today date and image parts to generation messages', () => {
		const messages = buildGenerationMessages('tasks', 'Завтра позвонить поставщику', '', {
			sourceNote: 'Notes/Project',
			today: '25.12.2026',
		});
		const user = String(messages[1].content);
		expect(user).toContain('Format: Tasks (Obsidian Tasks).');
		expect(user).toContain('[[Notes/Project|Project]]');
		expect(user).toContain("Today's date: 25.12.2026");
		expect(user).toContain('Завтра позвонить поставщику');

		const imageMessages = buildGenerationMessages('checklist', '', '', {
			imageDataUrl: 'data:image/png;base64,AAA',
		});
		expect(String(imageMessages[0].content)).toContain('image is attached');
		const content = imageMessages[1].content;
		expect(Array.isArray(content)).toBe(true);
		const parts = content as ApiContentPart[];
		expect(parts[0].type).toBe('text');
		expect((parts[0] as { text: string }).text).toContain('Format: Checklist.');
		expect((parts[0] as { text: string }).text).not.toContain('Source text:');
		expect(parts[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } });
	});

	it('adds image parts and image rule to chat messages', () => {
		const messages = buildChatMessages({
			history: [],
			userText: 'Что на фото?',
			contextBlock: '',
			imageDataUrl: 'data:image/jpeg;base64,BBB',
		});
		expect(String(messages[0].content)).toContain('attached image');
		const last = messages[messages.length - 1];
		expect(Array.isArray(last.content)).toBe(true);
		const parts = last.content as ApiContentPart[];
		expect(parts).toEqual([
			{ type: 'text', text: 'Что на фото?' },
			{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,BBB' } },
		]);
	});
});
