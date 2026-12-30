<script lang="ts">
	import { resolve } from '$app/paths';
	import AnalystPanel from '#lib/components/AnalystPanel.svelte';
	import BarList from '#lib/components/BarList.svelte';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import PriceChart from '#lib/components/PriceChart.svelte';
	import Ref from '#lib/components/Ref.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import { C, GROUP_COLORS } from '#lib/components/palette.ts';
	import { lastDays, RANGES, type Range } from '#lib/domain/companies.ts';
	import { HORIZON_LABELS, horizon, horizonDefinition } from '#lib/domain/horizon.ts';
	import { AREAS, GROUP_LABELS, REGION_LABELS, REGIONS } from '#lib/domain/areas.ts';
	import { basisAmounts, basisTags, builtMetric, companyBases, METRIC_TEXT } from '#lib/domain/capacity.ts';
	import { fundLookedThrough } from '#lib/domain/lookthrough.ts';
	import { CAPACITY_METRICS } from '#lib/data.ts';
	import { capacity, day, measure, money, percents, usdBn } from '#lib/format.ts';
	import { MARKET_VALUE_MAX_AGE_DAYS } from '#lib/market.ts';
	import { sourceNumber } from '#lib/sources.ts';

	let { data } = $props();

	const co = $derived(data.company);
	const s = $derived(data.snapshot);
	const cap = $derived(data.capacity);
	const fund = $derived(cap?.fund ?? null);
	// What "capacity" means differs by kind of company (builtMetric); a group with no capacity figure shows none.
	const CAP_ROWS = $derived(
		(
			[
				['builtGw', builtMetric(co.group)],
				['pipelineGw', 'pipeline_gw'],
				['storageGwhPerYear', 'storage_gwh_per_year']
			] as const
		).flatMap(([key, metric]) => (metric ? [{ key, metric, label: METRIC_TEXT[metric].label, unit: CAPACITY_METRICS[metric] }] : []))
	);
	const notes = $derived(
		CAP_ROWS.flatMap((r) => {
			const f = data.figures[r.metric];
			return f && cap?.[r.key] !== 0 ? [`${r.label}: ${f.note}, ${day(f.asOf)}`] : [];
		})
	);
	// The basis each report states (consolidated, pro rata, lower bound), for the figures shown; they count as reported.
	const tags = $derived.by(() => {
		const shown = Object.fromEntries(CAP_ROWS.map((r) => [r.metric, cap?.[r.key] ?? 0]));
		return basisTags(shown, basisAmounts(shown, companyBases(data.figures)));
	});
	// Why a figure is "No data": Leyden quotes only the company's own reports.
	const missing = $derived(CAP_ROWS.filter((r) => cap?.[r.key] === null).map((r) => r.label.toLowerCase()));
	const capacityLead = $derived.by(() => {
		const why = "Leyden quotes only the company's own reports and has not found";
		if (!notes.length) return `No sourced capacity figures for this company yet: ${why} them in one.`;
		const none = missing.length ? ` No data for ${missing.join(' or ')}: ${why} ${missing.length > 1 ? 'these figures' : 'this figure'} in one.` : '';
		return notes.join('. ') + '.' + none;
	});
	// Raw, so the chosen entry stays the same object as in RANGES and compares equal.
	let range: Range = $state.raw(RANGES[2]);
	const series = $derived(lastDays(data.history, range.days));
	const hz = $derived(s && horizon(s));
	// The day of the market value, or why there is none although the provider has one.
	const valueDate = $derived(
		!s?.marketValueAsOf
			? ''
			: s.marketValueTooOld
				? `market data too old: from ${day(s.marketValueAsOf)}, more than ${MARKET_VALUE_MAX_AGE_DAYS} days ago`
				: s.marketCapUsdBn !== null
					? `as of ${day(s.marketValueAsOf)}`
					: ''
	);
	/** Bar rows for shares of a whole, with one precision per list. */
	function shareRows(items: { label: string; value: number; color: string }[]) {
		const text = percents(items.map((it) => it.value));
		return items.map((it, i) => ({ ...it, text: text[i] }));
	}
	const fundMix = $derived(shareRows(AREAS.flatMap((a) => (fund?.mix[a] ? [{ label: GROUP_LABELS[a], value: fund.mix[a], color: GROUP_COLORS[a] }] : []))));
	const fundRegions = $derived(shareRows(REGIONS.flatMap((r) => (fund?.regions[r] ? [{ label: REGION_LABELS[r], value: fund.regions[r], color: C.blue }] : []))));
	const holdingText = $derived(percents(data.holdings.map((h) => h.weight)));
	/** Holdings shown before the fold; the rest sit in a disclosure, so the list stays about as tall as the side. */
	const TOP_HOLDINGS = 8;
	// Without a price chart the main column has room, so the countries go there instead of the side.
	const countriesInMain = $derived((!s || s.priceFromFile) && !fund);
	const panelNote = $derived.by(() => {
		const role = co.group === 'fund' ? "Role and countries from Leyden's company list" : "Role and countries from the company's annual report";
		if (data.marketInfo.capacityMock) return `${role}; all other figures in this panel${data.splits.length ? ', apart from the split by country,' : ''} from the market data provider.`;
		if (fund) return `${role}${fund.source ? `; regions from the issuer's country weights as of ${day(fund.source.asOf)}` : ''}.`;
		return `${role}; analyst figures from the market data provider.`;
	});
	// Look-through counts only the holdings among the companies Leyden lists that have a market value.
	const coverage = $derived(fund ? fundLookedThrough(fund, data.holdingValues) : 0);
	const countryOf = (iso: string) => data.countries.find((c) => c.iso === iso) ?? { iso, name: iso, hasData: false };
	const split = $derived(new Set(data.splits.flatMap((sp) => sp.rows.map((r) => r.iso))));
	const unsplit = $derived(data.countries.filter((c) => !split.has(c.iso)));
	const caption = (sp: (typeof data.splits)[number]) => METRIC_TEXT[sp.metric].caption(day(sp.total.asOf));
	const splitRows = (sp: (typeof data.splits)[number]) => {
		const unit = CAPACITY_METRICS[sp.metric];
		const rows = sp.rows.map((r) => {
			const c = countryOf(r.iso);
			return { label: c.name, value: r.value, text: capacity(r.value, unit), color: C.navy, href: c.hasData ? resolve(`/?country=${r.iso}#map`) : undefined };
		});
		const n = sp.others.isos.length;
		if (n) rows.push({ label: `${n} other countries`, value: sp.others.value, text: capacity(sp.others.value, unit), color: C.blue, href: undefined });
		if (sp.rest) rows.push({ label: 'Not split by country', value: sp.rest, text: capacity(sp.rest, unit), color: C.pale, href: undefined });
		return rows;
	};
	const plan = $derived(
		s?.plan && {
			title: s.plan.kind === 'production' ? 'Production plan' : 'Build-out plan',
			note: s.plan.kind === 'production' ? 'Stated yearly output goal against current yearly output.' : 'Stated capacity goal against capacity delivered so far.',
			rows: [
				{ label: s.plan.kind === 'production' ? 'Goal, GW a year' : 'Goal, GW', value: s.plan.goalGw, text: measure(s.plan.goalGw, 'GW', 0), color: C.pale },
				{ label: s.plan.kind === 'production' ? 'Current, GW a year' : 'Delivered, GW', value: s.plan.doneGw, text: measure(s.plan.doneGw, 'GW', 0), color: C.navy }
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
				{#if s?.priceFromFile}
					<h2 class="kicker">Share price</h2>
					<p data-testid="file-price"><strong class="tnum">{money(s.price, s.currency)}</strong> on {day(s.asOf)}</p>
					<SourceNote sources={data.sources} ids={[]} market={{ ...data.marketInfo, provider: 'iShares holdings files' }} lead="There is no price history from {data.marketInfo.provider}." />
				{:else if s}
					<h2 class="kicker">Share price</h2>
					<noscript><p class="no-js">Showing one year. The other ranges and reading single prices need JavaScript.</p></noscript>
					<div class="seg js-only" role="group" aria-label="Price range">
						{#each RANGES as r (r.key)}
							<button class="btn" aria-pressed={r === range} onclick={() => (range = r)}>{r.key}</button>
						{/each}
					</div>
					<PriceChart {series} currency={s.currency} label="{co.name}, {range.key}" />
					<SourceNote sources={data.sources} ids={[]} market={data.marketInfo} lead="{data.marketInfo.priceInterval === 'week' ? 'Weekly' : 'Daily'} closing prices in {s.currency}." />

				{:else}
					<p class="meta" data-testid="no-data">
						{#if data.covered}
							No price data yet: {data.marketInfo.provider} has not sent prices for this listing. Data for a newly added company arrives within a day.
						{:else}
							No price data: {data.marketInfo.provider} does not cover listings in {co.exchange}, so Leyden has no price or market value for {co.name}. Without a market value, a holding in {co.name} is not counted in a portfolio's look-through. If you run this site, you can add a price file: see prices/README.md.
						{/if}
					</p>
				{/if}
				<h2 class="visually-hidden">Key figures</h2>
				<dl class="facts">
					<!-- In US dollars whatever the listing's currency, as look-through uses it. -->
					{#if s}<div data-testid="market-value">
							<dt>Market value, USD</dt>
							<dd class:none={s.marketCapUsdBn === null}>
								{s.marketCapUsdBn === null ? 'No data' : usdBn(s.marketCapUsdBn)}{#if valueDate}<span class="qual"
										><span class="visually-hidden">,</span><span data-testid="market-value-asof">{valueDate}</span></span
									>{/if}
							</dd>
						</div>{/if}
					{#if cap && co.group !== 'fund'}
						{#each CAP_ROWS as r (r.key)}
							<!-- Zero means the figure does not apply (a storage maker builds no capacity of its own), so it is left out. -->
							{@const v = cap[r.key]}
							{@const b = tags[r.metric]}
							{#if v !== 0}<div>
									<dt>{r.label}</dt>
									<dd class:none={v === null}>
										{v === null ? 'No data' : capacity(v, r.unit)}{#if b}<span class="basis" data-testid="capacity-basis">
												({b})</span
											>{/if}
									</dd>
								</div>{/if}
						{/each}
					{/if}
					{#if co.group !== 'fund' && hz}<div><dt>Projection label</dt><dd class="label projection">{HORIZON_LABELS[hz]}</dd></div>{/if}
				</dl>
				{#if s?.marketValueShares}
					{@const sh = s.marketValueShares}
					<p class="meta" data-testid="market-value-shares">
						Market value: {measure(sh.count / 1e6, 'million', 0)} shares issued on {day(sh.asOf)}<Ref n={[sourceNumber(data.sources, sh.sourceId)]} /> times the share price on {day(s.asOf)}.
					</p>
				{/if}
				{#if cap && co.group !== 'fund' && !data.marketInfo.capacityMock}
					<div data-testid="capacity-source"><SourceNote sources={data.sources} ids={cap.capacitySourceIds} lead={capacityLead} /></div>
				{/if}
				{#if s && co.group !== 'fund'}<p class="meta" data-testid="horizon-definition">{horizonDefinition(data.marketInfo.projection2030)}</p>{/if}
				{#if fund}
					<div class="block" data-testid="fund-holdings">
						<h2 class="kicker">Look-through holdings</h2>
						<p class="meta">Funds have no analyst ratings. These are the fund's holdings among the companies Leyden lists, by weight.</p>
						{#snippet holdingList(from: number, to: number)}
							<ul class="holdings">
								{#each data.holdings.slice(from, to) as h, i (h.ticker)}
									<li>
										{#if h.listed}<a href={resolve('/companies/[ticker]', { ticker: h.ticker })}>{h.name}</a>{:else}{h.name}{/if}
										<strong>{holdingText[from + i]}</strong>
									</li>
								{/each}
							</ul>
						{/snippet}
						{@render holdingList(0, TOP_HOLDINGS)}
						{#if data.holdings.length > TOP_HOLDINGS}
							<details class="others" data-testid="more-holdings">
								<summary>Show the {data.holdings.length - TOP_HOLDINGS} other holdings</summary>
								{@render holdingList(TOP_HOLDINGS, data.holdings.length)}
							</details>
						{/if}
						<p class="meta" data-testid="fund-coverage">Looked through: {percents([coverage])[0]} of {co.ticker}'s weight; the rest is not counted.</p>
						{#if fund.source}
							<div data-testid="fund-source">
								<SourceNote sources={data.sources} ids={[fund.source.id]} lead="Holdings as of {day(fund.source.asOf)}, from the issuer." />
							</div>
						{:else}
							<SourceNote sources={data.sources} ids={[]} market={data.marketInfo} lead="Holdings and weights." />
						{/if}
					</div>
				{/if}
				{#if countriesInMain}{@render countries()}{/if}
			</div>

			<aside class="side">
				{#if fund}
					<div>
						<!-- Sourced holdings cover only the companies Leyden lists, so the area split cannot speak for the whole fund. -->
						<h2 class="kicker">{fund.source ? 'By area, holdings Leyden lists' : 'By area, whole fund'}</h2>
						<BarList rows={fundMix} max={1} height={12} track={C.track} />
					</div>
					<div>
						<h2 class="kicker">By region, whole fund</h2>
						<BarList rows={fundRegions} max={1} height={12} track={C.track} />
					</div>
				{:else if s?.consensus}
					<AnalystPanel consensus={s.consensus} price={s.price} currency={s.currency} asOf={s.consensusAsOf ?? null} priceAsOf={s.asOf} />
				{:else if s?.consensusTooOld}
					<p class="meta" data-testid="analysts-too-old">No analyst data: the market data provider's figures are more than {MARKET_VALUE_MAX_AGE_DAYS} days old.</p>
				{:else}
					<p class="meta">{s && data.marketInfo.mock ? 'No analyst cover.' : s ? `No analyst figures from ${data.marketInfo.provider}.` : 'No analyst data.'}</p>
				{/if}

				{#if plan}
					<div data-testid="plan">
						<h2 class="kicker">{plan.title}</h2>
						<BarList rows={plan.rows} max={plan.rows[0].value} height={12} track={C.track} />
						<p class="meta">{plan.note}</p>
					</div>
				{/if}

				{#if !countriesInMain}{@render countries()}{/if}
				<SourceNote
					sources={data.sources}
					ids={fund?.source ? [co.sourceId, fund.source.id] : [co.sourceId]}
					market={fund && !data.marketInfo.capacityMock ? undefined : data.marketInfo}
					lead={panelNote}
				/>
			</aside>
		</div>
		<Disclaimer />
	</article>
</div>

{#snippet countries()}
	<div class="block" data-testid="countries">
		<h2 class="kicker">Countries active</h2>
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
		<!-- Countries without a figure of their own: a long list folds away, so the column does not run far below the other. -->
		{#snippet rest()}
			{#if unsplit.length > 8}
				<details class="others" data-testid="other-countries">
					<summary>{data.splits.length ? `Show the ${unsplit.length} other countries` : `Show all ${unsplit.length} countries`}</summary>
					{@render chips()}
				</details>
			{:else if unsplit.length}
				{#if data.splits.length}<p class="meta">{data.splits.some((sp) => sp.others.isos.length) ? 'Other countries' : 'Also active in'}</p>{/if}
				{@render chips()}
			{/if}
		{/snippet}
		{#each data.splits as sp, i (sp.metric)}
			<div class="split" data-testid="split-{sp.metric}">
				<p class="meta">{caption(sp)}</p>
				<BarList rows={splitRows(sp)} height={8} track={C.track} />
				<!-- Right under the last bars, whose "other countries" row it opens. -->
				{#if i === data.splits.length - 1}{@render rest()}{/if}
				<SourceNote
					sources={data.sources}
					ids={sp.sourceIds}
					lead="From the company's own report{data.marketInfo.capacityMock ? ', not mock data' : ''}. Total {capacity(sp.total.value, CAPACITY_METRICS[sp.metric])}, as reported: {sp.total.note}."
				/>
			</div>
		{:else}
			{@render rest()}
		{/each}
	</div>
{/snippet}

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
	/* The basis and the date qualify the figure, in the small sans of a label. */
	.basis,
	.qual {
		display: block;
		font: 400 var(--t-xs) / 1.45 var(--sans);
		color: var(--muted);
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
	.main > .block {
		margin-top: 16px;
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
