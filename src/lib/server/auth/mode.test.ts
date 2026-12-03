import { describe, expect, it } from 'vitest';
import { isDevOrTest, linkOrigin } from './mode.ts';

const attacker = new URL('https://evil.example/auth/request');

describe('isDevOrTest', () => {
	it('is true only for the Vite dev server or NODE_ENV=test', () => {
		expect(isDevOrTest({}, true)).toBe(true);
		expect(isDevOrTest({ NODE_ENV: 'test' }, false)).toBe(true);
		expect(isDevOrTest({}, false)).toBe(false);
		expect(isDevOrTest({ NODE_ENV: 'development' }, false)).toBe(false);
		expect(isDevOrTest({ NODE_ENV: 'production' }, false)).toBe(false);
	});
});

describe('linkOrigin', () => {
	it('always uses ORIGIN when it is set, whatever the Host header says', () => {
		expect(linkOrigin(attacker, { ORIGIN: 'https://leyden.example.org' }, false)).toBe('https://leyden.example.org');
		expect(linkOrigin(attacker, { ORIGIN: 'https://leyden.example.org/', NODE_ENV: 'test' }, true)).toBe(
			'https://leyden.example.org'
		);
	});

	it('refuses to fall back to the request in a built server without NODE_ENV', () => {
		expect(linkOrigin(attacker, {}, false)).toBeNull();
		expect(linkOrigin(attacker, { NODE_ENV: 'development' }, false)).toBeNull();
		expect(linkOrigin(attacker, { NODE_ENV: 'production' }, false)).toBeNull();
	});

	it('falls back to the request origin in dev and test', () => {
		expect(linkOrigin(new URL('http://localhost:5173/x'), {}, true)).toBe('http://localhost:5173');
		expect(linkOrigin(new URL('http://localhost:4173/x'), { NODE_ENV: 'test' }, false)).toBe('http://localhost:4173');
	});

	it('treats an unparsable ORIGIN as not configured, without falling back', () => {
		expect(linkOrigin(attacker, { ORIGIN: 'not a url' }, true)).toBeNull();
	});
});
