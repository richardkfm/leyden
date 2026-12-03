<script lang="ts">
	import type { LookThrough } from '#lib/domain/lookthrough.ts';
	import { HORIZON_LABELS } from '#lib/domain/companies.ts';
	import { formatShare } from '#lib/domain/units.ts';

	let { byHorizon, total }: { byHorizon: LookThrough['byHorizon']; total: number } = $props();

	// Shades of one neutral blue, so no label stands out as better than another.
	const SEGMENTS = [
		{ key: 'quick', label: HORIZON_LABELS.quick, col: '#12324F', def: 'Mean 12-month analyst target at least 15% above today’s price.' },
		{ key: 'long', label: HORIZON_LABELS.long, col: '#4D7396', def: 'Otherwise, a projected gain of 60% or more by 2030.' },
		{ key: 'steady', label: HORIZON_LABELS.steady, col: '#A9BED1', def: 'Listed companies and funds that meet neither.' },
		{ key: 'other', label: 'Not in Leyden’s list', col: '#DAD6CC', def: 'Counted as 0 W: not looked through.' }
	] as const;

	const segs = $derived(SEGMENTS.map((s) => ({ ...s, share: total ? byHorizon[s.key] / total : 0 })));
	const aria = $derived('Portfolio split: ' + segs.map((s) => s.label + ' ' + formatShare(s.share)).join(', '));
</script>

<div class="panel" data-testid="horizon">
	<p class="kicker">Analyst and 2030 projections</p>
	<div class="bar" role="img" aria-label={aria}>
		{#each segs as s (s.key)}
			<div style:width="{s.share * 100}%" style:background={s.col}></div>
		{/each}
	</div>
	<ul>
		{#each segs as s (s.key)}
			<li>
				<span><span class="sw" style:background={s.col}></span>{s.label}</span><strong>{formatShare(s.share)}</strong>
				<span class="meta def">{s.def}</span>
			</li>
		{/each}
	</ul>
	<p class="meta hair rules">Labels describe projections, which are often wrong. They are not advice.</p>
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.bar {
		display: flex;
		height: 28px;
		background: #ece9e2;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
	}
	li {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 8px;
	}
	.def {
		flex-basis: 100%;
		font-size: 12px;
		padding-left: 16px;
	}
	.sw {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
	}
	.rules {
		padding-top: 10px;
	}
</style>
