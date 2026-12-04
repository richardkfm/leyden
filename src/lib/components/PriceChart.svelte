<script lang="ts">
	import { innerTicks, linear, linePath, nearestIndex, thin } from '#lib/chart.ts';
	import { changePct } from '#lib/domain/companies.ts';
	import type { PricePoint } from '#lib/market.ts';
	import { axisMoney, day, money, signedPct } from '#lib/format.ts';
	import { C } from './palette.ts';

	let { series, currency, label }: { series: PricePoint[]; currency: string; label: string } = $props();

	let width = $state(640);
	const w = $derived(Math.max(300, width));
	const h = $derived(w < 480 ? 200 : 240);
	const lo = $derived(Math.min(...series.map((p) => p.close)));
	const hi = $derived(Math.max(...series.map((p) => p.close)));
	// The domain hugs the data; the round ticks sit inside it.
	const dom = $derived([lo * 0.97, hi * 1.03] as [number, number]);
	const yTicks = $derived(innerTicks(dom[0], dom[1], 6));
	const yLabels = $derived(axisMoney(yTicks, currency));
	// Room for the longest label at 12px (at most about 9px a character, ₩ and digits included), so none is cut off on phones.
	const m = $derived({ l: 0, r: Math.max(...yLabels.map((s) => s.length)) * 9 + 8, t: 8, b: 22 });
	const x = $derived(linear([0, series.length - 1], [m.l, w - m.r]));
	const y = $derived(linear(dom, [h - m.b, m.t]));
	const pts = $derived(thin(series.map((p, i) => [i, p.close] as [number, number]), 260));
	const line = $derived(linePath(pts.map(([i, v]) => [x(i), y(v)])));
	const area = $derived(`${line} L${x(series.length - 1).toFixed(1)} ${h - m.b} L${x(0).toFixed(1)} ${h - m.b} Z`);
	const xTicks = $derived([0, Math.round((series.length - 1) / 2), series.length - 1]);

	let cursor: number | null = $state(null);
	const at = $derived(cursor === null ? series.length - 1 : Math.min(cursor, series.length - 1));
	const ch = $derived(changePct(series.slice(0, at + 1)));

	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
		const px = ((e.clientX - r.left) / r.width) * w;
		cursor = nearestIndex((px - m.l) / (w - m.l - m.r), series.length);
	}
	// A tap on a phone ends with pointerleave; keep its value on screen until the next tap.
	function leave(e: PointerEvent) {
		if (e.pointerType !== 'touch') cursor = null;
	}
	function key(e: KeyboardEvent) {
		const step = Math.max(1, Math.round(series.length / 40));
		const next = { ArrowLeft: at - step, ArrowRight: at + step, Home: 0, End: series.length - 1 }[e.key];
		if (next === undefined) return;
		e.preventDefault();
		cursor = Math.min(series.length - 1, Math.max(0, next));
	}
	const summary = $derived(
		`${label}: price from ${money(series[0].close, currency)} on ${day(series[0].date)} to ${money(series[series.length - 1].close, currency)} on ${day(series[series.length - 1].date)}, ` +
			`${signedPct(changePct(series))}. Low ${money(lo, currency)}, high ${money(hi, currency)}.`
	);
</script>

<p class="readout tnum" aria-live="polite" data-testid="price-readout">
	<span class="serif price">{money(series[at].close, currency)}</span>
	<span class="chg" style:color={ch >= 0 ? C.up : C.down}><span aria-hidden="true">{ch >= 0 ? '▲' : '▼'}</span> {signedPct(ch)} since {day(series[0].date)}</span>
	<span class="meta">{cursor === null ? 'latest, ' + day(series[at].date) : day(series[at].date)}</span>
</p>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a focusable group the keyboard can explore, with a live readout above) -->
<div class="frame" bind:clientWidth={width} tabindex="0" role="group" aria-label="Price chart. Use the left and right arrow keys to read prices." onkeydown={key} onblur={() => (cursor = null)}>
	<svg viewBox="0 0 {w} {h}" role="img" aria-label={summary} onpointerdown={move} onpointermove={move} onpointerleave={leave} data-testid="price-chart">
		{#each yTicks as t, i (t)}
			<line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={C.grid} />
			<text x={w - m.r + 6} y={y(t) + 4} class="tick">{yLabels[i]}</text>
		{/each}
		{#each xTicks as i, k (k)}
			<text x={x(i)} y={h - 6} class="tick" text-anchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}>{day(series[i].date)}</text>
		{/each}
		<path d={area} fill={C.navy} fill-opacity="0.08" />
		<path d={line} fill="none" stroke={C.navy} stroke-width="2" data-testid="price-line" />
		{#if cursor !== null}
			<line x1={x(at)} x2={x(at)} y1={m.t} y2={h - m.b} stroke="#121212" />
			<circle cx={x(at)} cy={y(series[at].close)} r="4.5" fill={C.navy} stroke="#fff" stroke-width="2" />
		{/if}
	</svg>
</div>

<style>
	.readout {
		font-size: var(--t-sm);
		min-height: 40px;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 12px;
	}
	.price {
		font-size: var(--t-xl);
		font-weight: 600;
	}
	.chg {
		font-weight: 600;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		font-family: var(--sans);
		touch-action: pan-y;
	}
	.tick {
		font-size: var(--t-xs);
		fill: var(--muted);
	}
</style>
