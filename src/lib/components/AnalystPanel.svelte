<script lang="ts">
	import { ratingCounts } from '#lib/domain/companies.ts';
	import { day, money } from '#lib/format.ts';
	import type { Consensus } from '#lib/market.ts';
	import { C } from './palette.ts';

	let {
		consensus: k,
		price,
		currency,
		asOf,
		priceAsOf
	}: { consensus: Consensus; price: number; currency: string; asOf: string | null; priceAsOf: string } = $props();

	// One neutral hue, darkest first: no green "buy" or red "sell" that would read as a signal.
	const parts = $derived([
		{ label: 'Buy', n: k.buy, color: C.navy, text: '#fff' },
		{ label: 'Hold', n: k.hold, color: C.blue, text: '#fff' },
		{ label: 'Sell', n: k.sell, color: C.pale, text: C.ink }
	]);
	const offsets = $derived(parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + p.n, 0) / k.analysts));

	// Target range scale: from a little below the lowest to a little above the highest of the targets and the price.
	const lo = $derived(Math.min(k.targetLow ?? k.targetMean, price) * 0.95);
	const hi = $derived(Math.max(k.targetHigh ?? k.targetMean, price) * 1.05);
	const range = $derived(k.targetLow !== null && k.targetHigh !== null ? { low: k.targetLow, high: k.targetHigh } : null);
	const pos = (v: number) => ((v - lo) / (hi - lo)) * 100;
</script>

<div data-testid="ratings">
	<h2 class="kicker">Analyst ratings · {k.analysts} analysts</h2>
	<svg class="bar" width="100%" height="22" role="img" aria-label="Analyst ratings: {k.buy} buy, {k.hold} hold, {k.sell} sell.">
		{#each parts as p, i (p.label)}
			{#if p.n}
				<rect x="{offsets[i] * 100}%" width="{(p.n / k.analysts) * 100}%" height="22" fill={p.color} />
				<text x="{offsets[i] * 100}%" dx="6" y="15" class="n" fill={p.text}>{p.n}</text>
			{/if}
		{/each}
	</svg>
	<p class="meta" data-testid="rating-counts">{ratingCounts(k)} From left: buy, hold, sell.</p>
</div>

<div data-testid="targets">
	<h2 class="kicker">12-month price targets</h2>
	<svg class="range" width="100%" height="34" role="img" aria-label="12-month price targets: {range ? `low ${money(range.low, currency)}, ` : ''}mean {money(k.targetMean, currency)}{range ? `, high ${money(range.high, currency)}` : ''}; price now {money(price, currency)}.">
		<rect x="0" width="100%" y="15" height="4" fill={C.grid} />
		{#if range}<rect x="{pos(range.low)}%" width="{pos(range.high) - pos(range.low)}%" y="13" height="8" fill={C.blue} />{/if}
		<rect x="{pos(k.targetMean)}%" width="2" y="6" height="22" fill={C.navy} />
		<circle cx="{pos(price)}%" cy="17" r="6" fill={C.paper} stroke={C.ink} stroke-width="2" />
	</svg>
	<p class="meta">
		{#if range}Low {money(range.low, currency)} · mean {money(k.targetMean, currency)} (line) · high {money(range.high, currency)} (band from low to high){:else}Mean {money(k.targetMean, currency)} (line){/if} · ring = price now
	</p>
</div>
<!-- Ratings and targets come with the market value, prices on their own schedule, so the two can differ. -->
{#if asOf}<p class="meta" data-testid="targets-asof">Ratings and targets as of {day(asOf)}; price as of {day(priceAsOf)}.</p>{/if}

<style>
	svg {
		display: block;
		margin: 8px 0;
		overflow: visible;
	}
	.n {
		font: 600 var(--t-xs) var(--sans);
	}
</style>
