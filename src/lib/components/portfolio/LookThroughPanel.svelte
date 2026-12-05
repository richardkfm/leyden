<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Currency, LookThrough } from '#lib/domain/lookthrough.ts';
	import { formatEnergy, formatMoney, formatPower, formatShare } from '#lib/domain/units.ts';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import Ref from '#lib/components/Ref.svelte';
	import type { MarketInfo } from '#lib/market.ts';

	interface Benchmark {
		/** Watts per person. */
		w: number;
		targetTw: number;
		targetYear: number;
		population: number;
		/** Numbers in the list on /sources. */
		targetRef: number | undefined;
		populationRef: number | undefined;
	}
	let {
		lt,
		currency,
		benchmark,
		market,
		empty = false,
		ondemo
	}: { lt: LookThrough; currency: Currency; benchmark: Benchmark | null; market: MarketInfo; empty?: boolean; ondemo: () => void } = $props();

	const pct = (v: number) => Math.round(v * 100) + '%';

	// Owned capacity only: makers' yearly shipments are a flow, not a share of what stands.
	const share = $derived(benchmark ? lt.ownedW / benchmark.w : 0);
	const holdingsWord = (n: number) => (n === 1 ? '1 holding' : `${n} holdings`);
</script>

<div class="panel" data-testid="lookthrough">
	<h2 class="kicker">Your look-through share</h2>
	{#if empty}
		<div class="empty" data-testid="lookthrough-empty">
			<p>Add a holding or load the demo portfolio to see your slice of the clean capacity the companies you hold own.</p>
			<button type="button" class="btn dark" onclick={ondemo}>Load demo portfolio</button>
		</div>
		<MockBanner {market} />
	{:else}
		<div>
			<p class="serif big" data-testid="owned-w">{formatPower(lt.ownedW)}</p>
			<p class="meta">
				of clean capacity owned by the companies you hold: your slice of what they own, by your share of each (amount ÷ market
				value). <a href="{resolve('/sources')}#methods-lookthrough" data-testid="methods-link">How look-through works</a>
			</p>
		</div>
		<MockBanner {market} />
		<div>
			<p class="serif mid" data-testid="shipped-w">{formatPower(lt.shippedWPerYear)} a year</p>
			<p class="meta">
				shipped by the makers you hold (solar modules, wind turbines), by your stake. A yearly flow, so it is shown apart and
				never added to what is owned.
			</p>
		</div>
		{#if lt.noMarketValue.count}
			<p class="meta warn" data-testid="no-market-value">
				{holdingsWord(lt.noMarketValue.count)} ({formatMoney(lt.noMarketValue.amount, currency)}) {lt.noMarketValue.count === 1 ? 'has' : 'have'}
				no market value from the market data provider, so {lt.noMarketValue.count === 1 ? 'it adds' : 'they add'} no watts. They still
				count in your transition share, mix and regions.
			</p>
		{/if}
		<div class="bench">
			{#if benchmark}
				<div class="row"><span>Your stake in owned capacity, against the {benchmark.targetYear} target per person</span><strong data-testid="benchmark-pct">{formatShare(share)} of {formatPower(benchmark.w)}</strong></div>
				<div class="track" role="img" aria-label="{formatShare(share)} of the per-person share of the {benchmark.targetYear} target{share > 1 ? ', above an equal share' : ''}">
					<div class="fill" style:width="{Math.min(100, share * 100)}%"></div>
				</div>
				{#if share > 1}<p class="meta" data-testid="benchmark-above">Above an equal share.</p>{/if}
				<p class="meta" data-testid="benchmark-framing">
					Your look-through share of capacity the companies own, compared with an equal share of the {benchmark.targetYear} target
					per person. Most of the world's capacity is not owned through listed shares.
				</p>
				<p class="meta" data-testid="benchmark-note">
					{benchmark.targetTw} TW<Ref n={[benchmark.targetRef]} />
					shared by {(benchmark.population / 1e9).toFixed(1)} billion people<Ref n={[benchmark.populationRef]} />
					is about {formatPower(benchmark.w)} each.
				</p>
			{:else}
				<p class="meta">Per-person benchmark: no data.</p>
			{/if}
		</div>
		{#if lt.funds.length}
			<ul class="meta coverage" data-testid="fund-coverage">
				{#each lt.funds as f (f.ticker)}
					<li>Looked through: {pct(f.coverage)} of {f.ticker}'s weight; the rest is not counted.</li>
				{/each}
			</ul>
		{/if}
		<div class="grid hair">
			<div><p class="serif mid" data-testid="pipeline-w">{formatPower(lt.pipelineW)}</p><p class="meta">in their project pipelines or order backlogs</p></div>
			<div><p class="serif mid" data-testid="storage-wh">{formatEnergy(lt.storageWhPerYear)}</p><p class="meta">of battery storage a year</p></div>
			<div><p class="serif mid" data-testid="transition-share">{lt.total ? formatShare(lt.transition / lt.total) : '0%'}</p><p class="meta">of your money is in the transition</p></div>
			<div><p class="serif mid" data-testid="total">{formatMoney(lt.total, currency)}</p><p class="meta">total entered</p></div>
		</div>
	{/if}
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.empty {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		font-size: var(--t-sm);
	}
	.big {
		font-size: var(--t-3xl);
		font-weight: 600;
		line-height: 1;
		padding-bottom: 4px;
	}
	.mid {
		font-size: var(--t-xl);
		font-weight: 600;
		line-height: 1.2;
	}
	.warn {
		color: var(--rust);
	}
	.bench {
		font-size: var(--t-sm);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.row strong {
		white-space: nowrap;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.track {
		height: 8px;
		background: var(--track);
		margin: 4px 0;
	}
	.fill {
		height: 8px;
		background: var(--navy);
	}
	.coverage {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.grid {
		padding-top: 12px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}
</style>
