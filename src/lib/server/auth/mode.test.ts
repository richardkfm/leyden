import { describe, expect, it } from 'vitest';
import { insecureOrigin, isDevOrTest, isTest, linkOrigin, localOriginServedElsewhere } from './mode.ts';

describe('localOriginServedElsewhere', () => {
	it('flags a localhost ORIGIN reached under another host name', () => {
		expect(localOriginServedElsewhere('http://localhost:3000', 'leyden.example.org')).toBe(true);
		expect(localOriginServedElsewhere('http://127.0.0.1:3000', '203.0.113.7:3000')).toBe(true);
	});

	it('flags a localhost ORIGIN reached on another port', () => {
		expect(localOriginServedElsewhere('http://localhost:3000', 'localhost:8080')).toBe(true);
		expect(localOriginServedElsewhere('http://localhost', 'localhost:3000')).toBe(true);
		expect(localOriginServedElsewhere('http://localhost', 'localhost:80')).toBe(false);
		expect(localOriginServedElsewhere('https://localhost', 'localhost:443')).toBe(false);
	});

	it('stays quiet for loopback requests or a real ORIGIN', () => {
		expect(localOriginServedElsewhere('http://localhost:3000', 'localhost:3000')).toBe(false);
		expect(localOriginServedElsewhere('http://localhost:3000', '127.0.0.1:3000')).toBe(false);
		expect(localOriginServedElsewhere('http://localhost:3000', '[::1]:3000')).toBe(false);
		expect(localOriginServedElsewhere('https://leyden.example.org', 'other.example')).toBe(false);
		expect(localOriginServedElsewhere(undefined, 'leyden.example.org')).toBe(false);
		expect(localOriginServedElsewhere('http://localhost:3000', null)).toBe(false);
		expect(localOriginServedElsewhere('http://localhost:3000', 'bad host/')).toBe(false);
	});
});

const attacker = new URL('https://evil.example/auth/request');

describe('isTest', () => {
	it('is true only for NODE_ENV=test, whatever else is set', () => {
		expect(isTest({ NODE_ENV: 'test' })).toBe(true);
		expect(isTest({})).toBe(false);
		expect(isTest({ NODE_ENV: 'development' })).toBe(false);
		expect(isTest({ NODE_ENV: 'production' })).toBe(false);
	});
});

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

describe('insecureOrigin', () => {
	const prod = { NODE_ENV: 'production' };
	it('a production server on plain http under a real host name or address: sign-in cookies would be dropped', () => {
		expect(insecureOrigin('http://192.168.1.10:3000', prod, false)).toBe(true);
		expect(insecureOrigin('http://leyden.lan', {}, false)).toBe(true);
	});
	it('https, loopback, dev, test or no ORIGIN: no warning', () => {
		expect(insecureOrigin('https://leyden.example.org', prod, false)).toBe(false);
		expect(insecureOrigin('http://localhost:3000', prod, false)).toBe(false);
		expect(insecureOrigin('http://127.0.0.1:3000', prod, false)).toBe(false);
		expect(insecureOrigin('http://[::1]:3000', prod, false)).toBe(false);
		expect(insecureOrigin('http://leyden.lan', { NODE_ENV: 'test' }, false)).toBe(false);
		expect(insecureOrigin('http://leyden.lan', prod, true)).toBe(false);
		expect(insecureOrigin(undefined, prod, false)).toBe(false);
		expect(insecureOrigin('not a url', prod, false)).toBe(false);
	});
});
