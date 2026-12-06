<script lang="ts">
	import { arcPath } from '#lib/chart.ts';
	import { share } from '#lib/format.ts';
	import { C } from './palette.ts';

	interface Slice {
		label: string;
		value: number;
		text: string;
		color: string;
	}
	interface Props {
		slices: Slice[];
		totalLabel: string;
		totalText: string;
		/** Accessible description of what the chart shows, before the values. */
		title: string;
	}
	let { slices, totalLabel, totalText, title }: Props = $props();

	// Hover and focus preview a slice; a click pins it. Kept apart so a click is not undone by the focus that came with it.
	let peek: number | null = $state(null);
	let pinned: number | null = $state(null);
	const active = $derived(peek ?? pinned);
	const total = $derived(slices.reduce((s, d) => s + d.value, 0));
	// Each slice's share of the total, 0..1, used by the arcs, the summary and the centre label alike.
	const shares = $derived(slices.map((d) => d.value / total));
	const segs = $derived.by(() => {
		let a = 0;
		return shares.map((f) => {
			const a0 = a;
			a += f * Math.PI * 2;
			return arcPath(120, 120, 64, 108, a0, a);
		});
	});
	const summary = $derived(title + ': ' + slices.map((d, i) => `${d.label} ${d.text} (${share(shares[i])})`).join(', ') + '.');
</script>

<!-- The centre text is HTML over the chart, so it stays on the type scale whatever width the chart scales to. -->
<div class="chart">
	<svg viewBox="0 0 240 240" role="img" aria-label={summary} onpointerleave={() => (peek = null)} data-testid="donut">
		{#each slices as d, i (d.label)}
			<path d={segs[i]} fill={d.color} opacity={active === null || active === i ? 1 : 0.3} stroke={C.paper} stroke-width="2" onpointerenter={() => (peek = i)} role="presentation" />
		{/each}
	</svg>
	<div class="centre" aria-hidden="true">
		<span class="lab" data-testid="donut-label">{active === null ? totalLabel : `${slices[active].label} · ${share(shares[active])}`}</span>
		<span class="val serif" data-testid="donut-value">{active === null ? totalText : slices[active].text}</span>
	</div>
</div>
<ul class="legend">
	{#each slices as d, i (d.label)}
		<li>
			<button
				type="button"
				aria-pressed={pinned === i}
				onclick={() => {
					pinned = pinned === i ? null : i;
					peek = null;
				}}
				onfocus={() => (peek = i)}
				onblur={() => (peek = null)}
				onpointerenter={() => (peek = i)}
				onpointerleave={() => (peek = null)}
			>
				<i style:background={d.color}></i>{d.label} <strong>{d.text}</strong>
			</button>
		</li>
	{/each}
</ul>

<style>
	.chart {
		position: relative;
		width: 100%;
		max-width: 260px;
		margin: 0 auto;
	}
	svg {
		width: 100%;
		height: auto;
		display: block;
	}
	/* Within the hole: its diameter is 128/240 of the chart's width. */
	.centre {
		position: absolute;
		inset: 0;
		margin: auto;
		width: 50%;
		height: 50%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		text-align: center;
		pointer-events: none;
	}
	.lab {
		font: var(--t-sm) / 1.2 var(--sans);
		color: var(--muted);
	}
	.val {
		font: 600 var(--t-lg) / 1.2 var(--serif);
		color: var(--ink);
	}
	.legend {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, max-content);
		justify-content: center;
		gap: 0 16px;
	}
	.legend button {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		min-height: 44px;
		padding: 0 8px;
		font-size: var(--t-sm);
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.legend button:focus-visible {
		outline: 2px solid var(--focus);
	}
	.legend i {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 4px;
	}
</style>
