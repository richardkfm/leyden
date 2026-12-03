<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import Scatter from '#lib/components/Scatter.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import Sparkline from '#lib/components/Sparkline.svelte';
	import { C, GROUP_COLORS } from '#lib/components/palette.ts';
	import { GROUP_LABELS, HORIZON_DEFINITION, HORIZON_LABELS, HORIZON_SHORT, upsidePct, yearChangePct } from '#lib/domain/companies.ts';
	import { horizon } from '#lib/domain/lookthrough.ts';
	import { money, signedPct } from '#lib/format.ts';

	let { data } = $props();

	const href = (ticker: string) => resolve('/companies/[ticker]', { ticker });
	const dots = $derived(
		data.companies.flatMap((c) => {
			const s = data.snapshots[c.ticker], up = s && upsidePct(s);
			return s && up !== null ? [{ key: c.ticker, name: c.name, x: s.pipelineGw, y: up, size: s.marketCapUsdBn, color: GROUP_COLORS[c.group], href: href(c.ticker) }] : [];
		})
	);
	const groups = $derived([...new Set(data.companies.filter((c) => c.group !== 'fund').map((c) => c.group))]);
	const countryName = $derived(data.countries.find((c) => c.iso === data.country)?.name);
	const companySource = $derived([...new Set(data.companies.map((c) => c.sourceId))]);
</script>

<svelte:head>
	<title>Companies · Leyden</title>
</svelte:head>

<div class="page">
	<section aria-labelledby="companies-title">
		<div class="head">
			<div class="title">
				<p class="kicker">Who closes the gap</p>
				<h1 id="companies-title" class="serif page-title">Companies: project pipeline against analyst expectations</h1>
			</div>
		</div>
		<MockBanner show={data.marketInfo.mock} />

		<form method="get" class="filter" data-sveltekit-keepfocus data-sveltekit-noscroll>
			<label for="country">Country where companies are active</label>
			<div class="row">
				<select
					id="country"
					name="country"
					value={data.country ?? ''}
					onchange={(e) => {
						const v = e.currentTarget.value;
						goto(v ? resolve(`/companies?country=${v}`) : resolve('/companies'), { reset: false });
					}}
				>
					<option value="">All countries</option>
					{#each data.countries as c (c.iso)}
						<option value={c.iso}>{c.name}</option>
					{/each}
				</select>
				<noscript><button class="btn" type="submit">Filter</button></noscript>
			</div>
			{#if countryName}
				<p class="meta" data-testid="filter-note">
					Showing {data.companies.length} active in {countryName}.
					<a href={resolve('/companies')}>Show all</a>
				</p>
			{/if}
		</form>

		<div class="grid">
			<div class="scatter">
				{#if dots.length}
					<Scatter {dots} />
					<div class="legend">
						{#each groups as g (g)}
							<span><i style:background={GROUP_COLORS[g]}></i>{GROUP_LABELS[g]}</span>
						{/each}
						<span>Circle size: market value</span>
					</div>
				{:else}
					<p class="meta">No company with analyst cover in this selection. Funds have no analyst targets.</p>
				{/if}
				<SourceNote sources={data.sources} ids={companySource} market={data.marketInfo} lead="Funds are not shown: they have no analyst targets." />
			</div>

			<div class="watch">
				<p class="kicker">Watchlist</p>
				<p class="meta small" data-testid="horizon-definition">{HORIZON_DEFINITION}</p>
				<ul data-testid="watchlist">
					{#each data.companies as c (c.ticker)}
						{@const s = data.snapshots[c.ticker]}
						{@const ch = yearChangePct(s)}
						{@const hz = horizon(s)}
						<li>
							<a href={resolve('/companies/[ticker]', { ticker: c.ticker })}>
								<span class="name">
									<span class="serif">{c.name}</span>
									<span class="meta small">{c.ticker} · {GROUP_LABELS[c.group]}</span>
									<!-- The separator sits inside the badge, so the label never wraps on its own or breaks in two. -->
									<span class="badge" data-testid="horizon-badge"><span class="meta small">·&nbsp;</span><span class="label-long">{HORIZON_LABELS[hz]}</span><span class="label-short">{HORIZON_SHORT[hz]}</span></span>
								</span>
								<Sparkline values={data.sparks[c.ticker]} color={ch >= 0 ? C.up : C.down} />
								<span class="px">
									<strong>{money(s.price, s.currency)}</strong>
									<span style:color={ch >= 0 ? C.up : C.down}><span aria-hidden="true">{ch >= 0 ? '▲' : '▼'}</span> {signedPct(ch)}<span class="visually-hidden"> in one year</span></span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
				<SourceNote sources={data.sources} ids={companySource} market={data.marketInfo} lead="Line: last 12 months. Change: one year. Labels describe analyst and 2030 projections, not advice." />
			</div>
		</div>

		<Disclaimer />
	</section>
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 24px;
	}
	section {
		padding: 20px 0 32px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 24px;
		align-items: flex-end;
	}
	.title {
		flex: 999 1 420px;
		min-width: 0;
	}
	.filter {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 13px;
		font-weight: 600;
	}
	.filter .row {
		display: flex;
		gap: 8px;
	}
	select {
		font: 16px var(--sans);
		min-height: 44px;
		max-width: 100%;
		border: 1px solid var(--ink);
		border-radius: 3px;
		padding: 0 8px;
		background: #fff;
	}
	.grid {
		display: flex;
		flex-wrap: wrap;
		gap: 32px 40px;
	}
	.scatter {
		flex: 1.2 1 420px;
		min-width: 0;
	}
	/* Side by side, the chart stays in view while the longer watchlist scrolls. */
	@media (min-width: 801px) {
		.scatter {
			position: sticky;
			top: 16px;
			align-self: flex-start;
		}
	}
	.watch {
		flex: 1 1 340px;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 18px;
		font-size: 12px;
		color: #333;
	}
	.legend i {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		margin-right: 6px;
	}
	ul {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
	}
	li a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 72px 92px;
		gap: 10px;
		align-items: center;
		padding: 8px;
		min-height: 48px;
		border-top: 1px solid var(--hair);
		color: var(--ink);
		text-decoration: none;
	}
	li a:hover {
		background: #efebe2;
	}
	.name {
		min-width: 0;
	}
	.name .serif {
		display: block;
		font-size: 16px;
		font-weight: 600;
		line-height: 1.2;
	}
	.small {
		font-size: 12px;
	}
	.badge {
		font-size: 11px;
		font-weight: 700;
		white-space: nowrap;
	}
	.px {
		text-align: right;
		font-size: 13px;
		display: flex;
		flex-direction: column;
	}
	.px span {
		font-weight: 600;
	}
	@media (max-width: 480px) {
		.scatter,
		.watch {
			flex-basis: 100%;
		}
		li a {
			grid-template-columns: minmax(0, 1fr) 72px 84px;
			gap: 6px;
		}
	}
</style>
