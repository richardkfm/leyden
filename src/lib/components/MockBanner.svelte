<script lang="ts">
	import type { MarketInfo } from '#lib/market.ts';

	/** short: one line next to the first mock figures, where the full banner sits further down the page. */
	let { market, short = false }: { market: MarketInfo; short?: boolean } = $props();
</script>

{#if short}
	{#if market.mock || market.capacityMock}
		<p class="mock" data-testid="mock-note">
			<strong>Demo {market.mock ? 'market' : 'capacity'} data:</strong> these watts are generated, not real.
		</p>
	{/if}
{:else if market.mock}
	<p class="mock" data-testid="mock-banner">
		<strong>Demo market data:</strong> prices, analyst targets and company capacity are generated, not real. Look-through
		results are illustrative until a real data provider is configured.
	</p>
{:else if market.capacityMock}
	<p class="mock" data-testid="mock-banner">
		<strong>Demo capacity data:</strong> prices, market values and analyst figures come from {market.provider}, but company
		capacity, pipeline, storage, plans and fund holdings are generated, not real. Look-through results are illustrative until
		these come from sourced data.
	</p>
{/if}

<style>
	.mock {
		font-size: var(--t-sm);
		line-height: 1.45;
		color: var(--ink);
		background: var(--mark);
		border-left: 3px solid var(--rust);
		padding: 8px 12px;
	}
	strong {
		color: var(--rust);
	}
</style>
