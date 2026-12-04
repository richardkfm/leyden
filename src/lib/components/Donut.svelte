<script lang="ts">
	import { arcPath } from '#lib/chart.ts';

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
	const share = (v: number) => Math.round((v / total) * 100) + '%';
	const segs = $derived.by(() => {
		let a = 0;
		return slices.map((d) => {
			const a0 = a;
			a += (d.value / total) * Math.PI * 2;
			return arcPath(120, 120, 64, 108, a0, a);
		});
	});
	const summary = $derived(title + ': ' + slices.map((d) => `${d.label} ${d.text} (${share(d.value)})`).join(', ') + '.');
</script>

<svg viewBox="0 0 240 240" role="img" aria-label={summary} onpointerleave={() => (peek = null)} data-testid="donut">
	{#each slices as d, i (d.label)}
		<path d={segs[i]} fill={d.color} opacity={active === null || active === i ? 1 : 0.3} stroke="#FBFAF7" stroke-width="2" onpointerenter={() => (peek = i)} role="presentation" />
	{/each}
	<text x="120" y="112" class="lab" text-anchor="middle">{active === null ? totalLabel : `${slices[active].label} · ${share(slices[active].value)}`}</text>
	<text x="120" y="140" class="val serif" text-anchor="middle">{active === null ? totalText : slices[active].text}</text>
</svg>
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
	svg {
		width: 100%;
		max-width: 260px;
		height: auto;
		display: block;
		margin: 0 auto;
		font-family: var(--sans);
	}
	.lab {
		font-size: var(--t-sm);
		fill: var(--muted);
	}
	/* Chart units: the SVG scales with its width, so this stays inside the hole on phones. */
	.val {
		font-size: var(--t-lg);
		font-weight: 600;
		fill: var(--ink);
		font-family: var(--serif);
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
