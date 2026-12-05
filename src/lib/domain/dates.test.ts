import { describe, expect, it } from 'vitest';
import { shiftDays } from './dates.ts';

describe('shiftDays', () => {
	it('moves across months, years and leap days', () => {
		expect(shiftDays('2026-12-03', 0)).toBe('2026-12-03');
		expect(shiftDays('2026-12-03', 29)).toBe('2027-01-01');
		expect(shiftDays('2024-03-01', -1)).toBe('2024-02-29');
		expect(shiftDays('2026-12-03', -365)).toBe('2025-12-03');
	});
});
