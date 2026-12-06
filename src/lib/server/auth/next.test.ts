import { describe, expect, it } from 'vitest';
import { refererPath, safeNext, signOutTarget } from './next.ts';

describe('safeNext', () => {
	it.each(['/', '/portfolio', '/ranking', '/companies?country=276', '/companies/VWS', '/#pace'])('keeps the path %s', (p) =>
		expect(safeNext(p)).toBe(p)
	);

	it.each([
		'//evil.example',
		'/\\evil.example',
		'\\\\evil.example',
		'https://evil.example/',
		'evil.example',
		'javascript:alert(1)',
		'/\t/evil.example',
		'/\n/evil.example',
		'/ /evil.example',
		'/x\\y',
		'/x\u0000',
		'',
		'/auth/verify?token=x',
		'/auth',
		'/.//evil.example',
		'/..//evil.example',
		'/a/..//evil.example',
		'/%2e//evil.example',
		'/a/../auth/verify',
		'/' + 'a'.repeat(600),
		null,
		42
	])('refuses %j', (p) => expect(safeNext(p)).toBeNull());

	it('drops the signed-out flag, which would be wrong after signing in', () => {
		expect(safeNext('/portfolio?signedout')).toBe('/portfolio');
	});
});

describe('refererPath', () => {
	const origin = 'https://leyden.example.org';
	it('returns the path of a page on this site', () => {
		expect(refererPath('https://leyden.example.org/ranking', origin)).toBe('/ranking');
		expect(refererPath('https://leyden.example.org/companies?country=276', origin)).toBe('/companies?country=276');
	});
	it('ignores other sites, other ports and junk', () => {
		expect(refererPath('https://evil.example/ranking', origin)).toBeNull();
		expect(refererPath('https://leyden.example.org:8443/ranking', origin)).toBeNull();
		expect(refererPath('not a url', origin)).toBeNull();
		expect(refererPath(null, origin)).toBeNull();
	});
});

describe('signOutTarget', () => {
	it('goes back to the page, flagging the pages that explain what changed', () => {
		expect(signOutTarget('/ranking')).toBe('/ranking');
		expect(signOutTarget('/portfolio')).toBe('/portfolio?signedout');
		expect(signOutTarget('/account?deleted')).toBe('/account?signedout');
		expect(signOutTarget(null)).toBe('/');
	});
});
