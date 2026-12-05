import { describe, expect, it } from 'vitest';
import { isUniqueViolation } from './index.ts';

describe('isUniqueViolation', () => {
	it('reads the Postgres code on the error or on its cause', () => {
		expect(isUniqueViolation({ code: '23505' })).toBe(true);
		expect(isUniqueViolation(new Error('wrapped', { cause: { code: '23505' } }))).toBe(true);
	});
	it('is false for other errors and for no error', () => {
		expect(isUniqueViolation({ code: '23503' })).toBe(false);
		expect(isUniqueViolation(new Error('x'))).toBe(false);
		expect(isUniqueViolation(null)).toBe(false);
		expect(isUniqueViolation(undefined)).toBe(false);
	});
});
