<script lang="ts">
	import { resolve } from '$app/paths';
	import AnalystPanel from '#lib/components/AnalystPanel.svelte';
	import BarList from '#lib/components/BarList.svelte';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import PriceChart from '#lib/components/PriceChart.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import { C, GROUP_COLORS } from '#lib/components/palette.ts';
	import { GROUP_LABELS, HORIZON_LABELS, horizonDefinition, lastDays, RANGES, type RangeKey } from '#lib/domain/companies.ts';
	import { AREAS, fundCoverage, horizon, REGIONS } from '#lib/domain/lookthrough.ts';
	import { CAPACITY_METRICS } from '#lib/data.ts';
	import { capacity, day, num, percents, usdBn } from '#lib/format.ts';
	import type { RegionKey } from '#lib/market.ts';

	let { data } = $props();

	const co = $derived(data.company);
	const s = $derived(data.snapshot);
	const cap = $derived(data.capacity);
	const fund = $derived(cap?.fund ?? null);
	// What "capacity" means differs by kind of company; the label says which figure it is.
	const CAP_ROWS = $derived([
		{ key: 'builtGw', label: co.group === 'own' ? 'Clean capacity owned' : 'Shipped a year', unit: 'GW', metric: co.group === 'own' ? 'owned_gw' : 'shipped_gw_per_year' },
		{ key: 'pipelineGw', label: 'Pipeline or backlog', unit: 'GW', metric: 'pipeline_gw' },
		{ key: 'storageGwhPerYear', label: 'Storage a year', unit: 'GWh', metric: 'storage_gwh_per_year' }
	] as const);
	const notes = $derived(
		CAP_ROWS.flatMap((r) => {
			const f = data.figures[r.metric];
			return f && cap?.[r.key] !== 0 ? [`${r.label}: ${f.note}, ${day(f.asOf)}`] : [];
		})
	);
	// Why a figure is "No data": Leyden quotes only the company's own reports.
	const missing = $derived(CAP_ROWS.filter((r) => cap?.[r.key] === null).map((r) => r.label.toLowerCase()));
	const capacityLead = $derived.by(() => {
		const why = "Leyden quotes only the company's own reports and has not found";
		if (!notes.length) return `No sourced capacity figures for this company yet: ${why} them in one.`;
		const none = missing.length ? ` No data for ${missing.join(' or ')}: ${why} ${missing.length > 1 ? 'these figures' : 'this figure'} in one.` : '';
		return notes.join('. ') + '.' + none;
	});
	let range: RangeKey = $state('1Y');
	const series = $derived(lastDays(data.history, RANGES.find((r) => r.key === range)!.days));
	const hz = $derived(s && horizon(s));
	/** Bar rows for shares of a whole, with one precision per list. */
	function shareRows(items: { label: string; value: number; color: string }[]) {
		const text = percents(items.map((it) => it.value));
		return items.map((it, i) => ({ ...it, text: text[i] }));
	}
	const holdingText = $derived(percents(data.holdings.map((h) => h.weight)));
	// Look-through counts only the holdings among the companies Leyden lists.
	const coverage = $derived(fund ? fundCoverage(fund, Object.fromEntries(data.holdings.filter((h) => h.listed).map((h) => [h.ticker, true]))) : 0);
	const countryName = (iso: string) => data.countries.find((c) => c.iso === iso)!;
	const split = $derived(new Set(data.splits.flatMap((sp) => sp.rows.map((r) => r.iso))));
	const unsplit = $derived(data.countries.filter((c) => !split.has(c.iso)));
	const caption = (sp: (typeof data.splits)[number]) => {
		const when = day(sp.total.asOf);
		return {
			owned_gw: `Clean capacity owned on ${when}, by country`,
			shipped_gw_per_year: `Shipped in the year to ${when}, by country`,
			pipeline_gw: `Pipeline or backlog on ${when}, by country`,
			storage_gwh_per_year: `Storage shipped in the year to ${when}, by country`
		}[sp.metric];
	};
	const splitRows = (sp: (typeof data.splits)[number]) => {
		const unit = CAPACITY_METRICS[sp.metric];
		const rows = sp.rows.map((r) => {
			const c = countryName(r.iso);
			return { label: c.name, value: r.value, text: capacity(r.value, unit), color: C.navy, href: c.hasData ? resolve(`/?country=${r.iso}#map`) : undefined };
		});
		const n = sp.others.isos.length;
		if (n) rows.push({ label: `${n} other countries`, value: sp.others.value, text: capacity(sp.others.value, unit), color: C.blue, href: undefined });
		if (sp.rest) rows.push({ label: 'Not split by country', value: sp.rest, text: capacity(sp.rest, unit), color: C.pale, href: undefined });
		return rows;
	};
	const REGION_LABELS: Record<RegionKey, string> = { '156': 'China', '840': 'United States', EU: 'European Union', '356': 'India', R: 'Rest of world' };
	const plan = $derived(
		s?.plan && {
			title: s.plan.kind === 'production' ? 'Production plan' : 'Build-out plan',
			note: s.plan.kind === 'production' ? 'Stated yearly output goal against current yearly output.' : 'Stated capacity goal against capacity delivered so far.',
			rows: [
				{ label: s.plan.kind === 'production' ? 'Goal, GW a year' : 'Goal, GW', value: s.plan.goalGw, text: num(s.plan.goalGw) + ' GW', color: C.pale },
				{ label: s.plan.kind === 'production' ? 'Current, GW a year' : 'Delivered, GW', value: s.plan.doneGw, text: num(s.plan.doneGw) + ' GW', color: C.navy }
			]
		}
	);
</script>

<svelte:head>
	<title>{co.name} ({co.ticker}) · Leyden</title>
</svelte:head>

<div class="page">
	<p class="back"><a href={resolve('/companies')}>← All companies</a></p>
	<article aria-labelledby="co-title">
		<div class="head">
			<div>
				<p class="kicker">{co.ticker} · {co.exchange} · {GROUP_LABELS[co.group]}</p>
				<h1 id="co-title" class="serif">{co.name}</h1>
				<p class="lede">{co.role}</p>
			</div>
		</div>
		<MockBanner market={data.marketInfo} />

		<div class="cols">
			<div class="main">
				{#if s}
					<h2 class="kicker">Share price</h2>
					<noscript><p class="no-js">Showing one year. The other ranges and reading single prices need JavaScript.</p></noscript>
					<div class="seg js-only" role="group" aria-label="Price range">
						{#each RANGES as r (r.key)}
							<button class="btn" aria-pressed={r.key === range} onclick={() => (range = r.key)}>{r.key}</button>
						{/each}
					</div>
					<PriceChart {series} currency={s.currency} label="{co.name}, {range}" />
					<SourceNote sources={data.sources} ids={[]} market={data.marketInfo} lead="{data.marketInfo.priceInterval === 'week' ? 'Weekly' : 'Daily'} closing prices in {s.currency}." />

				{:else}
					<p class="meta" data-testid="no-data">
						{#if data.covered}
							No price data yet: {data.marketInfo.provider} has not sent prices for this listing. Data for a newly added company arrives within a day.
						{:else}
							No price data: {data.marketInfo.provider} does not cover listings in {co.exchange}, so Leyden has no price or market value for {co.name}. Without a market value, a holding in {co.name} is not counted in a portfolio's look-through.
						{/if}
					</p>
				{/if}
				<h2 class="visually-hidden">Key figures</h2>
				<dl class="facts">
					<!-- In US dollars whatever the listing's currency, as look-through uses it. -->
					{#if s}<div data-testid="market-value"><dt>Market value, USD</dt><dd class:none={s.marketCapUsdBn === null}>{s.marketCapUsdBn === null ? 'No data' : usdBn(s.marketCapUsdBn)}</dd></div>{/if}
					{#if cap && co.group !== 'fund'}
						{#each CAP_ROWS as r (r.key)}
							<!-- Zero means the figure does not apply (a storage maker builds no capacity of its own), so it is left out. -->
							{#if cap[r.key] !== 0}<div><dt>{r.label}</dt><dd class:none={cap[r.key] === null}>{cap[r.key] === null ? 'No data' : capacity(cap[r.key]!, r.unit)}</dd></div>{/if}
						{/each}
					{/if}
					{#if co.group !== 'fund' && hz}<div><dt>Projection label</dt><dd class="label">{HORIZON_LABELS[hz]}</dd></div>{/if}
				</dl>
				{#if cap && co.group !== 'fund' && !data.marketInfo.capacityMock}
					<div data-testid="capacity-source"><SourceNote sources={data.sources} ids={cap.capacitySourceIds} lead={capacityLead} /></div>
				{/if}
				{#if s && co.group !== 'fund'}<p class="meta" data-testid="horizon-definition">{horizonDefinition(data.marketInfo.projection2030)}</p>{/if}
			</div>

			<aside class="side">
				{#if fund}
					<div data-testid="fund-holdings">
						<h2 class="kicker">Look-through holdings</h2>
						<p class="meta">Funds have no analyst ratings. These are the fund's holdings among the companies Leyden lists, by weight.</p>
						<ul class="holdings">
							{#each data.holdings as h, i (h.ticker)}
								<li>
									{#if h.listed}<a href={resolve('/companies/[ticker]', { ticker: h.ticker })}>{h.name}</a>{:else}{h.name}{/if}
									<strong>{holdingText[i]}</strong>
								</li>
							{/each}
						</ul>
						<p class="meta" data-testid="fund-coverage">Looked through: {percents([coverage])[0]} of {co.ticker}'s weight; the rest is not counted.</p>
					</div>
					<div>
						<!-- Sourced holdings cover only the companies Leyden lists, so the area split cannot speak for the whole fund. -->
						<h2 class="kicker">{fund.sourceId ? 'By area, holdings Leyden lists' : 'By area, whole fund'}</h2>
						<BarList rows={shareRows(AREAS.filter((a) => fund!.mix[a]).map((a) => ({ label: GROUP_LABELS[a], value: fund!.mix[a]!, color: GROUP_COLORS[a] })))} max={1} height={12} track={C.track} />
					</div>
					<div>
						<h2 class="kicker">By region, whole fund</h2>
						<BarList
							rows={shareRows(REGIONS.filter((r) => fund!.regions[r]).map((r) => ({ label: REGION_LABELS[r], value: fund!.regions[r]!, color: C.blue })))}
							max={1}
							height={12}
							track={C.track}
						/>
					</div>
					{#if fund.sourceId}
						<div data-testid="fund-source">
							<SourceNote sources={data.sources} ids={[fund.sourceId]} lead="Holdings as of {day(fund.asOf!)}; country weights from the issuer, by region." />
						</div>
					{/if}
				{:else if s?.consensus}
					<AnalystPanel consensus={s.consensus} price={s.price} currency={s.currency} />
				{:else}
					<p class="meta">{s ? 'No analyst cover.' : 'No analyst data.'}</p>
				{/if}

				{#if plan}
					<div data-testid="plan">
						<h2 class="kicker">{plan.title}</h2>
						<BarList rows={plan.rows} max={plan.rows[0].value} height={12} track={C.track} />
						<p class="meta">{plan.note}</p>
					</div>
				{/if}

				<div data-testid="countries">
					<h2 class="kicker">Countries active</h2>
					{#each data.splits as sp (sp.metric)}
						<div class="split" data-testid="split-{sp.metric}">
							<p class="meta">{caption(sp)}</p>
							<BarList rows={splitRows(sp)} height={8} track={C.track} />
							<SourceNote
								sources={data.sources}
								ids={sp.sourceIds}
								lead="From the company's own report{data.marketInfo.capacityMock ? ', not mock data' : ''}. Total {capacity(sp.total.value, CAPACITY_METRICS[sp.metric])}, as reported: {sp.total.note}."
							/>
						</div>
					{/each}
					{#snippet chips()}
						<ul class="chips">
							{#each unsplit as c (c.iso)}
								<li>
									{#if c.hasData}
										<a class="chip" href={resolve(`/?country=${c.iso}#map`)}>{c.name}</a>
									{:else}
										<span class="chip">{c.name}</span>
									{/if}
								</li>
							{/each}
						</ul>
					{/snippet}
					<!-- A long list folds away, so the sidebar does not run far below the main column. -->
					{#if unsplit.length > 8}
						<details class="others" data-testid="other-countries">
							<summary>{unsplit.length} {data.splits.length ? 'other countries' : 'countries'}</summary>
							{@render chips()}
						</details>
					{:else}
						{#if data.splits.length && unsplit.length}<p class="meta">{data.splits.some((sp) => sp.others.isos.length) ? 'Other countries' : 'Also active in'}</p>{/if}
						{@render chips()}
					{/if}
				</div>
				<SourceNote sources={data.sources} ids={[co.sourceId]} market={data.marketInfo} lead={data.marketInfo.capacityMock ? `Role and countries from the company's annual report; all other figures in this panel${data.splits.length ? ', apart from the split by country,' : ''} from the market data provider.` : "Role and countries from the company's annual report; analyst figures from the market data provider."} />
			</aside>
		</div>
		<Disclaimer />
	</article>
</div>

<style>
	.back {
		padding-top: 12px;
		font-size: var(--t-sm);
	}
	.back a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	article {
		padding: 8px 0 0;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 8px 16px;
	}
	.head .kicker {
		color: var(--muted);
	}
	h1 {
		line-height: 1.1;
		padding: 4px 0;
	}
	.cols {
		display: flex;
		flex-wrap: wrap;
		gap: 32px 40px;
	}
	.main {
		flex: 2 1 520px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.side {
		flex: 1 1 300px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.seg .btn {
		min-width: 48px;
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 32px;
		margin: 12px 0 0;
		padding-top: 12px;
		border-top: 1px solid var(--hair);
	}
	.facts dt {
		font-size: var(--t-xs);
		color: var(--muted);
	}
	.facts dd {
		margin: 0;
		font: 600 var(--t-lg) / 1.3 var(--serif);
	}
	/* A label, not a figure: sans, sitting on the figures' baseline. */
	.facts dd.label {
		font: 600 var(--t-sm) / 1.3 var(--sans);
		padding-top: 4px;
	}
	/* An absent value stays quieter than the real figures beside it. */
	.facts dd.none {
		font: 400 var(--t-sm) / 1.3 var(--sans);
		color: var(--muted);
		padding-top: 4px;
	}
	ul {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
	}
	.holdings li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 44px;
		border-top: 1px solid var(--hair);
		font-size: var(--t-sm);
	}
	.holdings a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.split {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 16px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	span.chip {
		color: var(--muted);
	}
	/* Keeps the disclosure marker; the padding makes it a 44px target. */
	.others summary {
		padding: 12px 0;
		line-height: 20px;
		width: fit-content;
		cursor: pointer;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--navy);
	}
	@media (max-width: 600px) {
		.main,
		.side {
			flex-basis: 100%;
		}
		.facts {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
