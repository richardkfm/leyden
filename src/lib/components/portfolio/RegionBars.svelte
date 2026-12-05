<script lang="ts">
	import { REGIONS } from '#lib/domain/lookthrough.ts';
	import { formatShare } from '#lib/domain/units.ts';
	import type { RegionKey } from '#lib/market.ts';

	let { regions, unsplit }: { regions: Record<RegionKey, number>; unsplit: number } = $props();

	const NAMES: Record<RegionKey, string> = { '156': 'China', '840': 'United States', EU: 'European Union', '356': 'India', R: 'Rest of world' };
	const rows = $derived([
		...REGIONS.map((r) => ({ key: r as string, name: NAMES[r], share: regions[r], unsplit: false })),
		{ key: 'unsplit', name: 'Not split by country', share: unsplit, unsplit: true }
	]);
	const max = $derived(Math.max(0, ...rows.map((r) => r.share)));
</script>

<ul data-testid="regions">
	{#each rows as r (r.key)}
		<li class:unsplit={r.unsplit} data-testid={r.unsplit ? 'region-unsplit' : undefined}>
			<div class="row"><span>{r.name}</span><strong>{formatShare(r.share)}</strong></div>
			<div class="bar" style:width="{max ? (r.share / max) * 100 : 0}%"></div>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: var(--t-sm);
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.bar {
		height: 12px;
		background: #3e6c96;
	}
	.unsplit {
		border-top: 1px solid var(--hair);
		padding-top: 8px;
		color: var(--muted);
	}
	/* Grey: a gap in the data, not a region. */
	.unsplit .bar {
		background: #c9c5bb;
	}
</style>
