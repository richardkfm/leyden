import { describe, expect, it } from 'vitest';
import { normalizeHandle, randomHandle } from './handle.ts';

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

describe('randomHandle', () => {
	it('is a valid handle', () => {
		const h = randomHandle(new Uint8Array([0, 35, 36, 200, 255, 7]));
		expect(normalizeHandle(h)).toBe(h);
		expect(h).toMatch(/^member_[a-z0-9]{6}$/);
	});
});
