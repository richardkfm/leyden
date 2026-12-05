import { describe, expect, it } from 'vitest';
import { HORIZON_DEFS, HORIZON_LABELS, HORIZON_SHORT, horizon, horizonDefinition, LONG_MIN_GAIN_PCT, QUICK_MIN_UPSIDE_PCT, upsidePct } from './horizon.ts';

const s = (targetMean: number | null, gain2030Pct: number | null = null) => ({
	price: 100,
	gain2030Pct,
	consensus: targetMean === null ? null : { analysts: 3, buy: 1, hold: 1, sell: 1, targetLow: null, targetMean, targetHigh: null }
});

describe('horizon', () => {
	it('uses the analyst target first, at exactly the threshold too', () => {
		expect(horizon(s(115))).toBe('quick');
		expect(horizon({ ...s(0), price: 0.1, consensus: { ...s(0).consensus!, targetMean: 0.115 } })).toBe('quick');
		expect(horizon(s(114.9, 80))).toBe('long');
	});
	it('falls back to the 2030 projection, then to neither', () => {
		expect(horizon(s(null, 60))).toBe('long');
		expect(horizon(s(null, 59.9))).toBe('steady');
		expect(horizon(s(null))).toBe('steady');
	});
	it('computes the upside in percent', () => {
		expect(upsidePct(s(120))).toBeCloseTo(20);
		expect(upsidePct(s(null))).toBeNull();
	});
});

describe('labels', () => {
	it('spell the thresholds from the constants', () => {
		expect(QUICK_MIN_UPSIDE_PCT).toBe(15);
		expect(LONG_MIN_GAIN_PCT).toBe(60);
		expect(HORIZON_LABELS).toEqual({ quick: 'Analyst target ≥15% above price', long: '2030 projection ≥60%', steady: 'Neither' });
		expect(HORIZON_SHORT).toEqual({ quick: 'Target ≥15%', long: '2030 ≥60%', steady: 'Neither' });
		expect(HORIZON_DEFS.quick).toContain('at least 15%');
		expect(HORIZON_DEFS.long).toContain('60% or more');
	});
	it('define themselves and say they are not advice', () => {
		expect(horizonDefinition(true)).toContain('2030 projection ≥60%: otherwise');
		expect(horizonDefinition(false)).toContain('The 2030 projection label is not used');
		for (const w of [true, false]) expect(horizonDefinition(w)).toMatch(/not advice\.$/);
	});
});
