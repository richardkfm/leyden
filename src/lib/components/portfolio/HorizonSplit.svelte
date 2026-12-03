<script lang="ts">
	import type { LookThrough } from '#lib/domain/lookthrough.ts';
	import { formatShare } from '#lib/domain/units.ts';

	let { byHorizon, total }: { byHorizon: LookThrough['byHorizon']; total: number } = $props();

	const SEGMENTS = [
		{ key: 'quick', label: 'Quick winners', col: '#C98A1E' },
		{ key: 'long', label: 'Long plays', col: '#12324F' },
		{ key: 'steady', label: 'Steady', col: '#8FB0CC' },
		{ key: 'other', label: 'Not transition', col: '#DAD6CC' }
	] as const;

	const segs = $derived(SEGMENTS.map((s) => ({ ...s, share: total ? byHorizon[s.key] / total : 0 })));
	const aria = $derived('Portfolio split: ' + segs.map((s) => s.label + ' ' + formatShare(s.share)).join(', '));
</script>

<div class="panel" data-testid="horizon">
	<p class="kicker">Quick winners and long plays</p>
	<div class="bar" role="img" aria-label={aria}>
		{#each segs as s (s.key)}
			<div style:width="{s.share * 100}%" style:background={s.col}></div>
		{/each}
	</div>
	<ul>
		{#each segs as s (s.key)}
			<li><span><span class="sw" style:background={s.col}></span>{s.label}</span><strong>{formatShare(s.share)}</strong></li>
		{/each}
	</ul>
	<div class="hair rules">
		<p class="meta"><strong>Quick winner:</strong> mean 12-month analyst target at least 15% above today's price.</p>
		<p class="meta"><strong>Long play:</strong> less near-term upside, but a projected gain of 60% or more by 2030.</p>
		<p class="meta"><strong>Steady:</strong> neither. Labels describe projections, which are often wrong, and are not advice.</p>
	</div>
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
		justify-content: space-between;
		gap: 8px;
	}
	.sw {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
	}
	.rules {
		padding-top: 10px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.rules strong {
		color: var(--ink);
	}
</style>
