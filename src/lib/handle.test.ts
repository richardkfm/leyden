import { describe, expect, it } from 'vitest';
import { isRandomHandle, normalizeHandle, randomHandle } from './handle.ts';

describe('normalizeHandle', () => {
	it.each([
		['ana', 'ana'],
		['  Solar_Siebert ', 'solar_siebert'],
		['abc_123', 'abc_123'],
		['x'.repeat(24), 'x'.repeat(24)]
	])('accepts %s', (input, out) => expect(normalizeHandle(input)).toBe(out));

	it.each(['', 'ab', 'x'.repeat(25), 'ana-b', 'ana b', 'anä', '<script>', 'a@b.cd', null, 42])('rejects %s', (v) =>
		expect(normalizeHandle(v)).toBeNull()
	);
});

describe('isRandomHandle', () => {
	it('tells a handle Leyden picked from one the user chose', () => {
		expect(isRandomHandle(randomHandle(new Uint8Array([1, 2, 3, 4, 5, 6])))).toBe(true);
		expect(isRandomHandle('solar_siebert')).toBe(false);
		expect(isRandomHandle('member_abc')).toBe(false);
	});
});

describe('randomHandle', () => {
	it('is a valid handle', () => {
		const h = randomHandle(new Uint8Array([0, 35, 36, 200, 255, 7]));
		expect(normalizeHandle(h)).toBe(h);
		expect(h).toMatch(/^member_[a-z0-9]{6}$/);
	});
});
