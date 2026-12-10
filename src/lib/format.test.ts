import { describe, expect, it } from 'vitest';
import { axisMoney, capacity, count, day, dayRange, energy, measure, money, moneyEntered, num, percents, power, rate, share, signedPct, tickDecimals, usdBn } from './format.ts';

/** Expected strings are written with ordinary spaces; units are joined with a no-break space. */
const sp = (s: string) => s.replace(/ /g, '\u00a0');

describe('format', () => {
	it('formats prices in their currency', () => {
		expect(money(123.456, 'USD')).toBe('$123.46');
		expect(money(312000, 'KRW')).toBe('₩312,000');
		expect(money(81.5, 'DKK')).toMatch(/^DKK\s81\.50$/);
	});
	it('signs percentages', () => {
		expect(signedPct(12.34)).toBe('+12.3%');
		expect(signedPct(-4)).toBe('\u22124.0%');
		expect(signedPct(-0.01)).toBe('0.0%');
	});
	it('formats rates and measures with a minus sign and a no-break space', () => {
		expect(rate(0.168)).toBe('16.8%');
		expect(rate(0.15)).toBe('15.0%');
		expect(rate(-0.003)).toBe('\u22120.3%');
		expect(measure(11.2, 'TW')).toBe(sp('11.2 TW'));
		expect(measure(10.6349, 'TW', 2)).toBe(sp('10.63 TW'));
		expect(measure(8.2e9 / 1e9, 'billion')).toBe(sp('8.2 billion'));
		expect(measure(-1.25, 'TWh')).toBe(sp('\u22121.3 TWh'));
		expect(measure(-0.04, 'TWh')).toBe(sp('0.0 TWh'));
		expect(capacity(-0.25)).toBe(sp('\u2212250 MW'));
	});
	it('gives an axis one precision', () => {
		expect(tickDecimals([0, 3, 6, 9, 12])).toBe(0);
		expect(tickDecimals([0, 2.5, 5, 7.5])).toBe(1);
	});
	it('formats numbers and dates', () => {
		expect(num(5155)).toBe('5,155');
		expect(day('2026-12-03')).toBe('3 Dec 2026');
	});
	it('gives a range of days, the year once when it is the same', () => {
		expect(dayRange('2026-11-27', '2026-12-04')).toBe('27 Nov to 4 Dec 2026');
		expect(dayRange('2026-12-30', '2027-01-02')).toBe('30 Dec 2026 to 2 Jan 2027');
		expect(dayRange('2026-12-04', '2026-12-04')).toBe('4 Dec 2026');
	});
});

describe('axisMoney', () => {
	const nb = (s: string) => s.replace(/\u00a0/g, ' ');
	it('drops needless decimals and keeps the ones the ticks need', () => {
		expect(axisMoney([500, 550, 600], 'DKK').map(nb)).toEqual(['DKK 500', 'DKK 550', 'DKK 600']);
		expect(axisMoney([10, 12.5, 15], 'USD')).toEqual(['$10.0', '$12.5', '$15.0']);
		expect(axisMoney([0.25, 0.5], 'USD')).toEqual(['$0.25', '$0.50']);
	});
	it('shortens large values', () => {
		expect(axisMoney([400_000, 450_000], 'KRW')).toEqual(['₩400k', '₩450k']);
		expect(axisMoney([1_250_000], 'KRW')).toEqual(['₩1.25M']);
	});
});

describe('capacity', () => {
	it('gives GW with one decimal from 1 GW up', () => {
		expect(capacity(10.814)).toBe(sp('10.8 GW'));
		expect(capacity(1)).toBe(sp('1.0 GW'));
		expect(capacity(2258.4)).toBe(sp('2,258.4 GW'));
		expect(capacity(0)).toBe(sp('0.0 GW'));
		expect(capacity(60, 'GWh')).toBe(sp('60.0 GWh'));
	});
	it('gives whole MW below 1 GW, so small figures never read as zero', () => {
		expect(capacity(0.99)).toBe(sp('990 MW'));
		expect(capacity(0.351)).toBe(sp('351 MW'));
		expect(capacity(0.032)).toBe(sp('32 MW'));
		expect(capacity(0.005)).toBe(sp('5 MW'));
		expect(capacity(0.4, 'GWh')).toBe(sp('400 MWh'));
	});
	it('rounds up into GW rather than printing 1,000 MW, and marks less than 1 MW', () => {
		expect(capacity(0.9996)).toBe(sp('1.0 GW'));
		expect(capacity(0.0004)).toBe(sp('< 1 MW'));
	});
	it('never breaks a line between the number and its unit', () => {
		for (const s of [capacity(0.4), capacity(12), power(41), power(41_000), energy(22), usdBn(3)]) expect(s).not.toMatch(/ /);
	});
});

describe('percents', () => {
	it('uses one precision for the whole list', () => {
		expect(percents([0.104, 0.05, 0.07])).toEqual(['10%', '5%', '7%']);
		expect(percents([0.104, 0.003])).toEqual(['10.4%', '0.3%']);
		expect(percents([0, 1])).toEqual(['0%', '100%']);
		// A share above zero never reads as 0, and does not force a decimal on the rest unless the decimal says something.
		expect(percents([0.00035, 0.1, 0.094, 0.00005, 0])).toEqual(['<1%', '10%', '9%', '<1%', '0%']);
		expect(percents([0.0003, 0.003, 0.5])).toEqual(['<0.1%', '0.3%', '50.0%']);
	});
});

describe('usdBn', () => {
	it('gives billions of dollars with one decimal', () => {
		expect(usdBn(15.94)).toBe(sp('$15.9 bn'));
		expect(usdBn(1234.5)).toBe(sp('$1,234.5 bn'));
		expect(usdBn(1.249)).toBe(sp('$1.2 bn'));
		expect(usdBn(0.04)).toBe(sp('$0.04 bn'));
		expect(usdBn(0.096)).toBe(sp('$0.1 bn'));
	});
});


describe('power', () => {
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
		expect(power(w)).toBe(sp(s));
	});
});

describe('energy', () => {
	it('uses watt-hour units', () => {
		expect(energy(12)).toBe(sp('12 Wh'));
		expect(energy(1500)).toBe(sp('1.50 kWh'));
	});
});

describe('moneyEntered', () => {
	it('shows cents only when the amount has them', () => {
		expect(moneyEntered(2500.5, 'EUR')).toBe('€2,500.50');
		expect(moneyEntered(0.49, 'EUR')).toBe('€0.49');
		expect(moneyEntered(1.5, 'USD')).toBe('$1.50');
		expect(moneyEntered(2502, 'EUR')).toBe('€2,502');
		// A converted amount is rounded to cents first.
		expect(moneyEntered(1082.7000000001, 'USD')).toBe('$1,082.70');
		expect(moneyEntered(99.999, 'EUR')).toBe('€100');
	});
});

describe('money, whole', () => {
	it('shows whole euros and dollars', () => {
		expect(money(15300.4, 'EUR', true)).toBe('€15,300');
		expect(money(99.5, 'USD', true)).toBe('$100');
	});
});

describe('share and count', () => {
	it('rounds to whole percent', () => {
		expect(share(0.456)).toBe('46%');
	});
	it('counts with the right noun', () => {
		expect(count(1, 'holding', 'holdings')).toBe('1 holding');
		expect(count(3, 'holding', 'holdings')).toBe('3 holdings');
	});
});
