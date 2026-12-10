import { describe, expect, it } from 'vitest';
import { describeLens, domain, formatValue, formatValues, legendEnds, LENSES, mix, NO_DATA, NO_DATA_CSS, NO_DATA_FILL, scale } from './lenses.ts';

describe('scale', () => {
	it('maps the ends to 0 and 1', () => {
		expect(scale(1, 1, 1000, true)).toBe(0);
		expect(scale(1000, 1, 1000, true)).toBe(1);
		expect(scale(10, 1, 1000, true)).toBeCloseTo(1 / 3);
		expect(scale(5, 0, 10, false)).toBe(0.5);
	});
	it('clamps out-of-range and non-positive log values', () => {
		expect(scale(-5, 1, 1000, true)).toBe(0);
		expect(scale(50, 0, 10, false)).toBe(1);
	});
	it('handles a flat domain', () => {
		expect(scale(3, 3, 3, false)).toBe(1);
	});
});

describe('domain', () => {
	it('uses min and max for log lenses', () => {
		expect(domain([5, 1, 300], true)).toEqual([1, 300]);
	});
	it('trims outliers for linear lenses', () => {
		const v = Array.from({ length: 101 }, (_, i) => i);
		v.push(10_000);
		const [lo, hi] = domain(v, false);
		expect(lo).toBeGreaterThanOrEqual(1);
		expect(hi).toBeLessThan(10_000);
	});
	it('returns a safe default when empty', () => {
		expect(domain([], true)).toEqual([0, 1]);
	});
});

const nb = (s: string) => s.replace(/\u00a0/g, ' ');

describe('formatValue and mix', () => {
	it('formats GW by size', () => {
		expect(nb(formatValue(2258.016, 'GW'))).toBe('2,258 GW');
		expect(nb(formatValue(21.47, 'GW'))).toBe('21.5 GW');
		expect(nb(formatValue(-0.25, 'GW'))).toBe('\u2212250 MW');
	});
	it('signs growth', () => {
		expect(nb(formatValue(4.78, '% a year'))).toBe('+4.8% a year');
		expect(nb(formatValue(-0.3, '% a year'))).toBe('\u22120.3% a year');
	});
	it('gives one list one precision, from its largest value', () => {
		expect(formatValues([440.2, 70.3, 46, 40, 97], 'GW').map(nb)).toEqual(['440 GW', '70 GW', '46 GW', '40 GW', '97 GW']);
		expect(formatValues([46.04, 5.21], 'GW').map(nb)).toEqual(['46.0 GW', '5.2 GW']);
		expect(formatValues([150, 0.3], 'GW').map(nb)).toEqual(['150 GW', '300 MW']);
		expect(formatValues([-120, 30], 'GW').map(nb)).toEqual(['\u2212120 GW', '30 GW']);
	});
	it('interpolates colours', () => {
		expect(mix([0, 0, 0], [100, 200, 255], 0.5)).toBe('rgb(50,100,128)');
	});
});

describe('scale edges', () => {
	it('clamps below the domain on linear lenses', () => {
		expect(scale(-20, -5, 5, false)).toBe(0);
		expect(scale(0, -5, 5, false)).toBe(0.5);
	});
	it('treats log values at or below 0.1 as the floor', () => {
		expect(scale(0, 0.1, 100, true)).toBe(0);
		expect(scale(-0.01, 0.01, 100, true)).toBe(0);
	});
});

describe('domain edges', () => {
	it('keeps negative ends on linear lenses (Demand)', () => {
		const v = Array.from({ length: 50 }, (_, i) => i - 10);
		const [lo, hi] = domain(v, false);
		expect(lo).toBeLessThan(0);
		expect(hi).toBeGreaterThan(0);
	});
	it('keeps the true minimum on log domains, so the legend shows a real value (Added)', () => {
		expect(domain([-0.01, 0, 5], true)).toEqual([-0.01, 5]);
	});
	it('handles a single value and does not mutate its input', () => {
		const v = [3, 1, 2];
		expect(domain([7], false)).toEqual([7, 7]);
		domain(v, false);
		expect(v).toEqual([3, 1, 2]);
	});
});

describe('formatValue edges', () => {
	it('switches to MW below 1 GW, as capacity() does, and GW precision at 10 and 100', () => {
		expect(nb(formatValue(0.999, 'GW'))).toBe('999 MW');
		expect(nb(formatValue(0.099, 'GW'))).toBe('99 MW');
		expect(nb(formatValue(0, 'GW'))).toBe('0 GW');
		expect(nb(formatValue(1, 'GW'))).toBe('1.00 GW');
		expect(nb(formatValue(10, 'GW'))).toBe('10.0 GW');
		expect(nb(formatValue(100, 'GW'))).toBe('100 GW');
		expect(nb(formatValue(-150.4, 'GW'))).toBe('\u2212150 GW');
	});
	it('formats percentages without a sign', () => {
		expect(nb(formatValue(42.6, '%'))).toBe('43%');
		expect(nb(formatValue(0, '% a year'))).toBe('0.00% a year');
	});
	it('shows small growth with two decimals instead of -0.0', () => {
		// Committed data: Cyprus demand -0.03, South Korea 0.01.
		expect(nb(formatValue(-0.03, '% a year'))).toBe('\u22120.03% a year');
		expect(nb(formatValue(0.01, '% a year'))).toBe('+0.01% a year');
		expect(nb(formatValue(-0.001, 'GW'))).toBe('\u22121 MW');
		expect(nb(formatValue(-0.0001, 'GW'))).toBe('< 1 MW');
	});
});

describe('mix ends', () => {
	it('returns the low and high colours at 0 and 1', () => {
		expect(mix([1, 2, 3], [4, 5, 6], 0)).toBe('rgb(1,2,3)');
		expect(mix([1, 2, 3], [4, 5, 6], 1)).toBe('rgb(4,5,6)');
	});
});

describe('LENSES', () => {
	it('has six layers with unique keys in display order', () => {
		expect(LENSES.map((l) => l.key)).toEqual(['built', 'added', 'planned', 'batteries', 'demand', 'gap']);
	});
});

describe('legend text', () => {
	const built = LENSES[0], demand = LENSES[4];
	it('fills in the data year', () => {
		expect(describeLens(built, 2025)).toBe('Installed renewable capacity, end of 2025, GW');
		expect(describeLens(demand, 2025)).toBe('Electricity demand growth, 2025 against 2024, % a year');
	});
	it('drops the year when a layer has no data', () => {
		expect(describeLens(LENSES[3], undefined)).toBe('Battery storage installed, GW');
	});
	it('marks clipped ends on linear lenses', () => {
		expect(legendEnds([-6, 12.8], demand).map(nb)).toEqual(['≤ \u22126.0% a year', '≥ +12.8% a year']);
	});
	it('labels the low end of a log lens with its floor when the minimum is below it', () => {
		expect(legendEnds([0, 2258], built).map(nb)).toEqual(['≤ 100 MW', '2,258 GW']);
		expect(legendEnds([-0.042, 440], LENSES[1]).map(nb)).toEqual(['≤ 100 MW', '440 GW']);
		expect(scale(-0.042, -0.042, 440, true)).toBe(scale(0.1, -0.042, 440, true));
		expect(legendEnds([0.1, 300], built).map(nb)).toEqual(['100 MW', '300 GW']);
		expect(legendEnds([1.5, 300], built).map(nb)).toEqual(['1.50 GW', '300 GW']);
	});
});

describe('no-data hatch', () => {
	const lum = (rgb: number[]) => {
		const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	};
	const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const ratio = (a: number[], b: number[]) => {
		const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
		return (x + 0.05) / (y + 0.05);
	};
	it('has lines that stand out from the low end of every layer', () => {
		for (const l of LENSES) expect(ratio(hex(NO_DATA.line), l.lo)).toBeGreaterThanOrEqual(2);
	});
	it('is a marker the globe can tell from any colour, and a CSS swatch with the same colours', () => {
		expect(NO_DATA_FILL).not.toMatch(/^(#|rgb)/);
		expect(NO_DATA_CSS).toContain(NO_DATA.line);
		expect(NO_DATA_CSS).toContain(NO_DATA.ground);
	});
});
