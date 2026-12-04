import { describe, expect, it } from 'vitest';
import { formatEnergy, formatMoney, formatPower, formatShare } from './units.ts';

describe('formatPower', () => {
	it.each([
		[0, '0 W'],
		[412.4, '412 W'],
		[999.6, '1.00 kW'],
		[999_700, '1.00 MW'],
		[1366, '1.37 kW'],
		[25_400, '25.4 kW'],
		[2_500_000, '2.50 MW'],
		[3.2e9, '3.20 GW'],
		[9_999, '10.0 kW'],
		[99_960, '100 kW'],
		[9_994, '9.99 kW'],
		[-9_999, '-10.0 kW']
	])('%d W is %s', (w, s) => {
		expect(formatPower(w)).toBe(s);
	});
});

describe('formatEnergy', () => {
	it('uses watt-hour units', () => {
		expect(formatEnergy(12)).toBe('12 Wh');
		expect(formatEnergy(1500)).toBe('1.50 kWh');
	});
});

describe('formatMoney', () => {
	it('shows whole euros and dollars', () => {
		expect(formatMoney(15300.4, 'EUR')).toBe('€15,300');
		expect(formatMoney(99.5, 'USD')).toBe('$100');
	});
});

describe('formatShare', () => {
	it('rounds to whole percent', () => {
		expect(formatShare(0.456)).toBe('46%');
	});
});
