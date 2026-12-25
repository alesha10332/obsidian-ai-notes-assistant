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
	extractDeltaContent,
	extractResponseContent,
	normalizeBaseUrl,
} from '../src/ai';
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
