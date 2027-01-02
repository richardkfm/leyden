<script lang="ts">
	import { resolve } from '$app/paths';
	import { metricSum, type Currency, type LookThrough } from '#lib/domain/lookthrough.ts';
	import { dayRange, energy, measure, money, nHoldings, percents, power, share } from '#lib/format.ts';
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
		demo = true
	}: { lt: LookThrough; currency: Currency; benchmark: Benchmark | null; market: MarketInfo; empty?: boolean; demo?: boolean } = $props();

	const pipeline = $derived(metricSum(lt.cover.pipeline, 'a pipeline figure'));
	const storage = $derived(metricSum(lt.cover.storage, 'a storage figure'));

	// Owned capacity only: makers' yearly shipments are a flow, not a share of what stands.
	const ofBenchmark = $derived(benchmark ? lt.ownedW / benchmark.w : 0);

	// Holdings without a market value: those on exchanges the provider never covers are told apart from those that may
	// get one later.
	const noValue = $derived.by(() => {
		const { count, amount, uncovered: u } = lt.noMarketValue;
		const one = count === 1, later = count - u.count;
		const where = `on ${u.count === 1 ? 'an exchange' : 'exchanges'} the provider does not cover (${u.exchanges.join(', ')})`;
		const split = !u.count ? '' : !later ? `: ${one ? 'it is' : 'they are'} ${where}` : `: ${u.count} (${money(u.amount, currency, true)}) ${u.count === 1 ? 'is' : 'are'} ${where}, ${later} may get one later`;
		return `${nHoldings(count)} (${money(amount, currency, true)}) ${one ? 'has' : 'have'} no market value from the market data provider, so ${one ? 'it adds' : 'they add'} no watts${split}. ${one ? 'It' : 'They'} still ${one ? 'counts' : 'count'} in your transition share, mix and regions.`;
	});
</script>

<div class="panel" data-testid="lookthrough">
	<h2 class="kicker">Your look-through share</h2>
	{#if empty}
		<div class="empty" data-testid="lookthrough-empty">
			<p>{demo ? 'Add a holding or load the demo portfolio' : 'Add a holding'} to see your slice of the wind and solar capacity the companies you hold own.</p>
		</div>
		<MockBanner {market} />
	{:else}
		<div>
			<p class="serif big" data-testid="owned-w">{power(lt.ownedW)}</p>
			<p class="meta">
				of wind and solar capacity owned by the companies you hold: your slice of what they own, by your share of each (amount ÷ market
				value). <a href="{resolve('/sources')}#methods-lookthrough" data-testid="methods-link">How look-through works</a>
			</p>
			{#if lt.ownedConsolidatedW > 0}
				<p class="meta" data-testid="owned-consolidated">
					Of which {power(lt.ownedConsolidatedW)} from consolidated figures, which include partners' shares.
				</p>
			{/if}
		</div>
		<MockBanner {market} />
		<p class="meta" data-testid="amounts-as-entered">
			{#if lt.marketValueDates}
				{@const d = lt.marketValueDates}
				<span data-testid="market-value-dates"
					>Market values {d.from === d.to ? 'as of' : 'from'} {dayRange(d.from, d.to)}{market.mock ? ', mock data' : ''}.</span
				>
			{/if}
			Amounts count as you entered them and do not follow share prices: when a company's market value falls, the same amount is a
			bigger stake, so your owned watts rise.
		</p>
		<div>
			<p class="serif mid" data-testid="shipped-w">{power(lt.shippedWPerYear)} a year</p>
			<p class="meta">
				shipped by the makers you hold (solar modules, wind turbines), by your stake. A yearly flow, so it is shown apart and
				never added to what is owned.
			</p>
		</div>
		{#if lt.noMarketValue.count}
			<p class="meta warn" data-testid="no-market-value">{noValue}</p>
		{/if}
		<div class="bench">
			{#if benchmark}
				<div class="row"><span>Your stake in wind and solar owned, against the {benchmark.targetYear} target per person</span><strong data-testid="benchmark-pct">{share(ofBenchmark)} of {power(benchmark.w)}</strong></div>
				<div class="track" role="img" aria-label="{share(ofBenchmark)} of the per-person share of the {benchmark.targetYear} target{ofBenchmark > 1 ? ', above an equal share' : ''}">
					<div class="fill" style:width="{Math.min(100, ofBenchmark * 100)}%"></div>
				</div>
				{#if ofBenchmark > 1}<p class="meta" data-testid="benchmark-above">Above an equal share.</p>{/if}
				<p class="meta" data-testid="benchmark-framing">
					Your look-through share of the wind and solar the companies own, compared with an equal share of the
					{benchmark.targetYear} target per person, which also counts hydro, geothermal and bioenergy. Most of the world's capacity
					is not owned through listed shares.
				</p>
				<p class="meta" data-testid="benchmark-note">
					{measure(benchmark.targetTw, 'TW')}<Ref n={[benchmark.targetRef]} />
					shared by {measure(benchmark.population / 1e9, 'billion')} people<Ref n={[benchmark.populationRef]} />
					is about {power(benchmark.w)} each.
				</p>
			{:else}
				<p class="meta">Per-person benchmark: no data.</p>
			{/if}
		</div>
		{#if lt.funds.length}
			<ul class="meta coverage" data-testid="fund-coverage">
				{#each lt.funds as f (f.ticker)}
					<li>Looked through: {percents([f.coverage])[0]} of {f.ticker}'s weight; the rest is not counted.{f.broad ? ' A broad fund: only its part in listed companies counts as in the transition.' : ''}</li>
				{/each}
			</ul>
		{/if}
		<div class="grid hair">
			<div>
				<p class="serif mid" data-testid="pipeline-w">{pipeline.noData ? 'No data' : power(lt.pipelineW)}</p>
				<p class="meta">in their project pipelines or order backlogs</p>
				{#if pipeline.note}<p class="meta warn" data-testid="pipeline-note">{pipeline.note}</p>{/if}
			</div>
			<div>
				<p class="serif mid" data-testid="storage-wh">{storage.noData ? 'No data' : energy(lt.storageWhPerYear)}</p>
				<p class="meta">of battery storage a year</p>
				{#if storage.note}<p class="meta warn" data-testid="storage-note">{storage.note}</p>{/if}
			</div>
			<div><p class="serif mid" data-testid="transition-share">{lt.total ? share(lt.transition / lt.total) : '0%'}</p><p class="meta">of your money is in the transition</p></div>
			<div><p class="serif mid" data-testid="total">{money(lt.total, currency, true)}</p><p class="meta">total entered</p></div>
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
