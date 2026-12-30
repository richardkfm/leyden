<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import Scatter from '#lib/components/Scatter.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import Sparkline from '#lib/components/Sparkline.svelte';
	import { C, GROUP_COLORS } from '#lib/components/palette.ts';
	import { GROUP_LABELS } from '#lib/domain/areas.ts';
	import { yearChangePct } from '#lib/domain/companies.ts';
	import { HORIZON_LABELS, HORIZON_SHORT, horizon, horizonDefinition, upsidePct } from '#lib/domain/horizon.ts';
	import { day, money, signedPct } from '#lib/format.ts';

	let { data } = $props();

	const href = (ticker: string) => resolve('/companies/[ticker]', { ticker });
	const dots = $derived(
		data.companies.flatMap((c) => {
			const s = data.snapshots[c.ticker], up = s && upsidePct(s);
			// A pipeline of 0 means the figure does not apply (a storage or grid maker), null that none is sourced.
			return s && up !== null && s.marketCapUsdBn && s.pipelineGw ? [{ key: c.ticker, name: c.name, tag: data.shortNames[c.ticker] ?? c.name, x: s.pipelineGw, y: up, size: s.marketCapUsdBn, color: GROUP_COLORS[c.group], href: href(c.ticker) }] : [];
		})
	);
	const listed = $derived(data.companies.filter((c) => c.group !== 'fund').length);
	const groups = $derived([...new Set(data.companies.filter((c) => c.group !== 'fund').map((c) => c.group))]);
	const countryName = $derived(data.countries.find((c) => c.iso === data.country)?.name);
	let countrySelect = $state<HTMLSelectElement>();
	// The link goes away once the filter is cleared, so focus moves to the select it cleared.
	async function showAll(e: MouseEvent) {
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		await goto(resolve('/companies'), { replace: true, reset: false });
		countrySelect?.focus();
	}
	const companySource = $derived([...new Set(data.companies.flatMap((c) => [c.sourceId, ...(data.snapshots[c.ticker]?.capacitySourceIds ?? [])]))]);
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
		<MockBanner market={data.marketInfo} />

		<form method="get" class="filter field" data-sveltekit-reset="false" data-sveltekit-replacestate>
			<label for="country">Country where companies are active</label>
			<div class="row">
				<select
					bind:this={countrySelect}
					id="country"
					name="country"
					value={data.country ?? ''}
					onchange={(e) => {
						const v = e.currentTarget.value;
						// Each change replaces the entry, so Back leaves the page instead of stepping through countries.
						goto(v ? resolve(`/companies?country=${v}`) : resolve('/companies'), { replace: true, reset: false });
					}}
				>
					<option value="">All countries</option>
					{#each data.countries as c (c.iso)}
						<option value={c.iso}>{c.name}</option>
					{/each}
				</select>
				<noscript><button class="btn" type="submit">Filter</button></noscript>
			</div>
			<!-- A status region, so a screen reader hears the new count after each change of the filter. -->
			<p class="meta" data-testid="filter-note">
				<span role="status" class:visually-hidden={!countryName}>{countryName ? `Showing ${data.companies.length} active in ${countryName}.` : `Showing all ${data.companies.length} companies and funds.`}</span>
				{#if countryName}<a href={resolve('/companies')} onclick={showAll}>Show all</a>{/if}
			</p>
		</form>

		<div class="grid">
			<div class="scatter">
				<h2 class="kicker">Pipeline against analyst targets</h2>
				{#if dots.length}
					<p class="meta" data-testid="scatter-count">
						Shows {dots.length} of {listed} companies{dots.length < listed ? ': the rest have no analyst target or market value, no sourced pipeline, or build no pipeline of their own' : ''}.
					</p>
					<Scatter {dots} />
					<div class="swatches">
						{#each groups as g (g)}
							<span><i class="sw dot" style:background={GROUP_COLORS[g]}></i>{GROUP_LABELS[g]}</span>
						{/each}
						<span>Circle size: market value</span>
					</div>
				{:else}
					<p class="meta">No company with analyst cover in this selection. Funds have no analyst targets.</p>
				{/if}
				<SourceNote sources={data.sources} ids={companySource} market={data.marketInfo} lead="Funds are not shown: they have no analyst targets." />
			</div>

			<div class="watch">
				<h2 class="kicker">Watchlist</h2>
				<p class="fine" data-testid="horizon-definition">{horizonDefinition(data.marketInfo.projection2030)}</p>
				<ul data-testid="watchlist">
					{#each data.companies as c (c.ticker)}
						{@const s = data.snapshots[c.ticker]}
						<li>
							<a href={resolve('/companies/[ticker]', { ticker: c.ticker })}>
								{#if s}
									{@const ch = yearChangePct(s)}
									{@const hz = horizon(s)}
									<span class="name">
										<span class="serif">{c.name}</span>
										<span class="fine">{c.ticker} · {GROUP_LABELS[c.group]}</span>
										<!-- On a line of its own, so rows keep the same height whatever the label's length. -->
										<span class="badge projection" data-testid="horizon-badge"><span class="label-long">{HORIZON_LABELS[hz]}</span><span class="label-short">{HORIZON_SHORT[hz]}</span></span>
									</span>
									{#if ch !== null}<Sparkline values={data.sparks[c.ticker]} color={ch >= 0 ? C.up : C.down} />{:else}<span></span>{/if}
									<span class="px tnum">
										<strong>{money(s.price, s.currency)}</strong>
										{#if ch !== null}<span style:color={ch >= 0 ? C.up : C.down}><span aria-hidden="true">{ch >= 0 ? '▲' : '▼'}</span> {signedPct(ch)}<span class="visually-hidden"> in one year</span></span>
										{:else}<small class="fine">{day(s.asOf)}</small>{/if}
									</span>
								{:else}
									<span class="name">
										<span class="serif">{c.name}</span>
										<span class="fine">{c.ticker} · {GROUP_LABELS[c.group]}</span>
									</span>
									<span class="px meta" data-testid="no-data">No data</span>
								{/if}
							</a>
						</li>
					{/each}
				</ul>
				<SourceNote sources={data.sources} ids={companySource} market={data.marketInfo} lead="Line: last 12 months. Change: one year.{data.companies.some((c) => data.snapshots[c.ticker]?.priceFromFile) ? ' Prices without a line come from iShares holdings files.' : ''} Labels describe analyst and 2030 projections, not advice." />
			</div>
		</div>

		<Disclaimer />
	</section>
</div>

<style>
	section {
		padding: 24px 0 0;
		display: flex;
		flex-direction: column;
		gap: 24px;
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
	.filter .row {
		display: flex;
		gap: 8px;
	}
	.filter .meta {
		font-weight: 400;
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
		gap: 4px;
	}
	.dot {
		border-radius: 50%;
	}
	ul {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
	}
	li a {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 72px 92px;
		gap: 12px;
		align-items: center;
		padding: 8px;
		min-height: 48px;
		border-top: 1px solid var(--hair);
		color: var(--ink);
		text-decoration: none;
		transition: background-color 120ms ease-out;
	}
	li a:hover {
		background: var(--hover);
	}
	.name {
		min-width: 0;
	}
	.name .serif {
		display: block;
		font-size: var(--t-md);
		font-weight: 600;
		line-height: 1.25;
	}
	.fine {
		display: block;
	}
	.badge {
		display: block;
		font-size: var(--t-xs);
		white-space: nowrap;
	}
	.px {
		text-align: right;
		font-size: var(--t-sm);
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
			gap: 8px;
		}
	}
</style>
