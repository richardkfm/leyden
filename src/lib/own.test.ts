import { describe, expect, it } from 'vitest';
import { own } from './own.ts';

describe('own', () => {
	const r: Record<string, number> = { '156': 1 };
	it('finds own keys', () => {
		expect(own(r, '156')).toBe(1);
	});
	it.each(['toString', 'constructor', '__proto__', 'valueOf', 'hasOwnProperty', '', null, undefined])('ignores %j', (k) => {
		expect(own(r, k)).toBeUndefined();
	});
});
