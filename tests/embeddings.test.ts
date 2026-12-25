import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestUrl } from 'obsidian';
import { cosineSimilarity, embedTexts } from '../src/embeddings';
import { setLocale } from '../src/i18n';

const mockRequest = vi.mocked(requestUrl as unknown as ReturnType<typeof vi.fn>);

beforeEach(() => {
	setLocale('en');
	mockRequest.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('cosineSimilarity', () => {
	it('computes similarity and handles zero vectors', () => {
		expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
		expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
		expect(cosineSimilarity([1, 0], [-1, 0])).toBeCloseTo(-1);
		expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
		expect(cosineSimilarity([], [1])).toBe(0);
	});
});

describe('embedTexts', () => {
	const config = { baseUrl: 'https://api.example.com/v1/', apiKey: 'sk-test', model: 'embed-small' };

	it('sends inputs and returns vectors ordered by index', async () => {
		mockRequest.mockResolvedValue({
			status: 200,
			json: {
				data: [
					{ index: 1, embedding: [0, 1] },
					{ index: 0, embedding: [1, 0] },
				],
			},
			text: '',
		});
		const vectors = await embedTexts(config, ['first', 'second']);
		expect(vectors).toEqual([
			[1, 0],
			[0, 1],
		]);
		const arg = mockRequest.mock.calls[0][0] as { url: string; headers: Record<string, string>; body: string };
		expect(arg.url).toBe('https://api.example.com/v1/embeddings');
		expect(arg.headers.Authorization).toBe('Bearer sk-test');
		expect(JSON.parse(arg.body)).toEqual({ model: 'embed-small', input: ['first', 'second'] });
	});

	it('returns an empty array for empty input without network', async () => {
		expect(await embedTexts(config, [])).toEqual([]);
		expect(mockRequest).not.toHaveBeenCalled();
	});

	it('throws on HTTP errors and size mismatch', async () => {
		mockRequest.mockResolvedValueOnce({ status: 401, json: { error: { message: 'bad key' } }, text: '' });
		await expect(embedTexts(config, ['x'])).rejects.toThrow(/401.*bad key/);
		mockRequest.mockResolvedValueOnce({ status: 200, json: { data: [] }, text: '' });
		await expect(embedTexts(config, ['x'])).rejects.toThrow();
	});

	it('times out', async () => {
		vi.useFakeTimers();
		mockRequest.mockImplementation(() => new Promise(() => undefined));
		const p = embedTexts({ ...config, timeoutSec: 5 }, ['x']);
		const assertion = expect(p).rejects.toThrow(/timed out/i);
		await vi.advanceTimersByTimeAsync(5000);
		await assertion;
	});

	it('requires a model', async () => {
		await expect(embedTexts({ ...config, model: '' }, ['x'])).rejects.toThrow();
	});

	it('blocks non-local requests in strict local mode before network', async () => {
		await expect(embedTexts({ ...config, localOnly: true }, ['x'])).rejects.toThrow(/Strict local mode/i);
		expect(mockRequest).not.toHaveBeenCalled();
		mockRequest.mockResolvedValue({ status: 200, json: { data: [{ index: 0, embedding: [1, 0] }] }, text: '' });
		const local = await embedTexts(
			{ ...config, baseUrl: 'http://127.0.0.1:11434/v1', localOnly: true },
			['x'],
		);
		expect(local).toEqual([[1, 0]]);
	});
});
