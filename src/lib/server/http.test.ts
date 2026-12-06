import { describe, expect, it } from 'vitest';
import { isSameOrigin, refuse } from './http.ts';

const url = new URL('https://leyden.example.org/api/portfolio');
const req = (method: string, headers: Record<string, string> = {}) => new Request(url, { method, headers });

describe('isSameOrigin', () => {
	it.each([
		['GET without Origin', req('GET'), true],
		['HEAD without Origin', req('HEAD'), true],
		['PUT without Origin', req('PUT'), false],
		['PUT from the same origin', req('PUT', { origin: url.origin }), true],
		['PUT from another origin', req('PUT', { origin: 'https://evil.example' }), false],
		['GET from another origin', req('GET', { origin: 'https://evil.example' }), false],
		['typed into the address bar (sec-fetch-site: none)', req('GET', { 'sec-fetch-site': 'none' }), true],
		['same-origin fetch', req('PUT', { 'sec-fetch-site': 'same-origin', origin: url.origin }), true],
		['same-site fetch', req('PUT', { 'sec-fetch-site': 'same-site', origin: url.origin }), false],
		['cross-site fetch', req('GET', { 'sec-fetch-site': 'cross-site' }), false]
	])('%s: %s', (_name, request, ok) => {
		expect(isSameOrigin(request, url)).toBe(ok);
	});
});

describe('refuse', () => {
	it('answers JSON that no cache keeps', async () => {
		const res = refuse(403, 'No.');
		expect(res.status).toBe(403);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(await res.json()).toEqual({ error: 'No.' });
	});
});
