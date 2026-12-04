<script lang="ts">
	import { REGIONS } from '#lib/domain/lookthrough.ts';
	import { formatShare } from '#lib/domain/units.ts';
	import type { RegionKey } from '#lib/market.ts';

	let { regions }: { regions: Record<RegionKey, number> } = $props();

	const NAMES: Record<RegionKey, string> = { '156': 'China', '840': 'United States', EU: 'European Union', '356': 'India', R: 'Rest of world' };
	const max = $derived(Math.max(0, ...REGIONS.map((r) => regions[r])));
</script>

<ul data-testid="regions">
	{#each REGIONS as r (r)}
		<li>
			<div class="row"><span>{NAMES[r]}</span><strong>{formatShare(regions[r])}</strong></div>
			<div class="bar" style:width="{max ? (regions[r] / max) * 100 : 0}%"></div>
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
</style>
