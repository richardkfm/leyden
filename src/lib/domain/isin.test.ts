import { describe, expect, it } from 'vitest';
import { isinOf, validIsin } from './isin.ts';

describe('isinOf', () => {
	it('reads a cell that has the form of an ISIN, whatever its case and outer spaces', () => {
		expect(isinOf(' de000ener6y0 ')).toBe('DE000ENER6Y0');
		expect(isinOf('Vestas Wind Systems')).toBeNull();
		expect(isinOf('ENER6Y')).toBeNull();
	});
});

describe('validIsin', () => {
	it('checks the check digit', () => {
		// Apple's ISIN, the usual worked example.
		expect(validIsin('US0378331005')).toBe(true);
		expect(validIsin('US0378331006')).toBe(false);
		expect(validIsin('US0378331')).toBe(false);
	});
});
