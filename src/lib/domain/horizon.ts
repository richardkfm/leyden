// Projection labels (internal keys quick / long / steady). They describe projections, which are often wrong, and
// are not advice; wording and colours stay neutral so no label reads as a buy signal.
import type { CompanySnapshot } from '../market.ts';

export type Horizon = 'quick' | 'long' | 'steady';

/** "Analyst target ≥15% above price": the mean 12-month analyst target at least this far above the price, in %. */
export const QUICK_MIN_UPSIDE_PCT = 15;
/** "2030 projection ≥60%": otherwise, a projected gain to 2030 of at least this much, in %. */
export const LONG_MIN_GAIN_PCT = 60;

/** Mean 12-month analyst target against the price now, in %. Null without analyst cover. */
export function upsidePct(s: Pick<CompanySnapshot, 'consensus' | 'price'>): number | null {
	return s.consensus ? (s.consensus.targetMean / s.price - 1) * 100 : null;
}

export function horizon(s: Pick<CompanySnapshot, 'consensus' | 'price' | 'gain2030Pct'>): Horizon {
	const up = upsidePct(s);
	// Rounded so a target exactly 15% above the price counts despite floating point.
	if (up !== null && Math.round(up * 1e4) >= QUICK_MIN_UPSIDE_PCT * 1e4) return 'quick';
	if (s.gain2030Pct !== null && s.gain2030Pct >= LONG_MIN_GAIN_PCT) return 'long';
	return 'steady';
}

export const HORIZON_LABELS: Record<Horizon, string> = {
	quick: `Analyst target ≥${QUICK_MIN_UPSIDE_PCT}% above price`,
	long: `2030 projection ≥${LONG_MIN_GAIN_PCT}%`,
	steady: 'Neither'
};
/** Short forms for narrow screens. */
export const HORIZON_SHORT: Record<Horizon, string> = { quick: `Target ≥${QUICK_MIN_UPSIDE_PCT}%`, long: `2030 ≥${LONG_MIN_GAIN_PCT}%`, steady: 'Neither' };
/** One sentence per label, for a legend. */
export const HORIZON_DEFS: Record<Horizon, string> = {
	quick: `Mean 12-month analyst target at least ${QUICK_MIN_UPSIDE_PCT}% above today’s price.`,
	long: `Otherwise, a projected gain of ${LONG_MIN_GAIN_PCT}% or more by 2030.`,
	steady: 'Listed companies and funds that meet neither, have no analyst cover or have no market data.'
};

/**
 * What the labels mean, shown next to their first use on each page. `with2030` is false when the market data
 * provider has no 2030 projections, so the "2030 projection ≥60%" label is never given.
 */
export function horizonDefinition(with2030: boolean): string {
	return (
		`${HORIZON_LABELS.quick}: the mean 12-month analyst target is at least ${QUICK_MIN_UPSIDE_PCT}% above today’s price. ` +
		(with2030
			? `${HORIZON_LABELS.long}: otherwise, a projected gain of ${LONG_MIN_GAIN_PCT}% or more by 2030. Neither: the rest. `
			: 'Neither: the rest, including companies without analyst cover. The 2030 projection label is not used: the market data provider has no 2030 projections. ') +
		'These describe projections, which are often wrong; they are not advice.'
	);
}
