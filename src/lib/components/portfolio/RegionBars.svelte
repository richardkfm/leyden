<script lang="ts">
	import { REGION_LABELS, REGIONS } from '#lib/domain/areas.ts';
	import { percents } from '#lib/format.ts';
	import type { RegionKey } from '#lib/market.ts';

	let { regions, unsplit }: { regions: Record<RegionKey, number>; unsplit: number } = $props();

	const rows = $derived([
		...REGIONS.map((r) => ({ key: r as string, name: REGION_LABELS[r], share: regions[r], unsplit: false })),
		{ key: 'unsplit', name: 'Not split by country', share: unsplit, unsplit: true }
	]);
	// List-aware, so a small share with a visible bar does not read "0%".
	const shown = $derived(percents(rows.map((r) => r.share)));
	const max = $derived(Math.max(0, ...rows.map((r) => r.share)));
</script>

<ul data-testid="regions">
	{#each rows as r, i (r.key)}
		<li class:unsplit={r.unsplit} data-testid={r.unsplit ? 'region-unsplit' : undefined}>
			<div class="row"><span>{r.name}</span><strong>{shown[i]}</strong></div>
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
		background: var(--blue);
	}
	.unsplit {
		border-top: 1px solid var(--hair);
		padding-top: 8px;
		color: var(--muted);
	}
	/* Grey: a gap in the data, not a region. */
	.unsplit .bar {
		background: var(--stone);
	}
</style>
