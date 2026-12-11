<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { resolve } from '$app/paths';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import { C, GROUP_COLORS, PRIVATE_MIX_COLOR } from '#lib/components/palette.ts';
	import { AREAS, GROUP_LABELS } from '#lib/domain/areas.ts';
	import { rankingRows, type PublicRankingEntry } from '#lib/domain/ranking.ts';
	import { percents } from '#lib/format.ts';

	let { data } = $props();

	const W = 620, X0 = 10, BASE = 100, H = 92;
	const cmax = $derived(Math.max(1, ...data.hist.counts));
	const bw = $derived(W / data.hist.counts.length);
	const x = (v: number) => X0 + (Math.min(v, data.hist.max) / data.hist.max) * W;
	const pct = (v: number) => (x(v) / 640) * 100;
	const ticks = $derived([0, 0.25, 0.5, 0.75, 1].map((f) => f * data.hist.max));
	const fmt = (v: number) => v.toLocaleString('en-US');

	const me = $derived(data.viewer?.entry ?? null);
	const rows = $derived(rankingRows(data.top, me, data.viewer?.standing?.rank ?? null));
	const mixLabel = (e: PublicRankingEntry) =>
		e.mix ? 'Mix: ' + AREAS.map((a) => `${GROUP_LABELS[a]} ${e.mix![a]}%`).join(', ') : 'Mix kept private';
</script>

<svelte:head><title>Ranking · Leyden</title></svelte:head>

<div class="page">
	<div class="head">
		<div>
			<p class="kicker">Ranking</p>
			<h1 class="serif page-title">Most wind and solar watts owned per €1,000 invested</h1>
		</div>
	</div>
	{#if !data.enabled}
		<p class="lede" data-testid="accounts-off">{NOT_SET_UP}</p>
	{:else}
		<MockBanner market={data.marketInfo} />
		<p class="meta measure" data-testid="ranking-measure">
			Ranks the wind and solar capacity each euro owns through the companies held, by stake, so no one's wealth is visible. Only
			capacity the companies own counts: makers' yearly shipments (solar modules, wind turbines) are a different measure and are left
			out. Figures count as each company reports them; a tag on company pages and holding lines says when a figure is
			consolidated (it includes partners' shares, so it can overstate a holder's share), pro rata or a lower bound. Holdings the
			market data provider gives no market value for add 0 W but still count in the euros, so they lower a portfolio's value.
			Only public accounts with a saved portfolio appear. Values use the market data shown on company pages{data.marketInfo.mock ? ', which is mock data for now' : data.marketInfo.capacityMock ? '; company capacity is mock data for now' : ''}.
			<a href="{resolve('/sources')}#methods-lookthrough" data-testid="methods-link">How the ranking is worked out</a>
		</p>
		<p class="meta measure" data-testid="ranking-prices">
			Amounts count as entered and do not follow share prices: when a company's market value falls, the same euros are a bigger
			stake, so the value of a portfolio holding it rises. Watts per €1,000 is also higher for companies whose shares are cheap
			compared with what they own, for example because they carry more debt or their price has fallen: it measures capacity per
			euro, not value for money.
		</p>

		{#if data.viewer}
			<p class="you" data-testid="you">
				{#if me}
					{@const st = data.viewer.standing!}
					Your value: <strong>{fmt(me.wattsPer1000Eur)} W</strong>, rank {st.rank} of {data.count}{st.tiedWith
						? `, tied with ${st.tiedWith} ${st.tiedWith === 1 ? 'other' : 'others'}`
						: ''}{st.betterThanPct ? `, higher than ${st.betterThanPct}% of the other public portfolios` : ''}.
					{#if data.viewer.noMarketValue}
						<span data-testid="you-no-market-value"
							>{percents([data.viewer.noMarketValue])[0]} of your portfolio has no market value
							from the market data provider.</span
						>
					{/if}
				{:else if data.viewer.isPublic}
					You are public but not ranked yet: there is no saved portfolio we can read in your account. <a href={resolve('/account')}>Account</a>
				{:else}
					Your portfolio is private, so you are not in the ranking. <a href={resolve('/account')}>Change visibility</a>
				{/if}
			</p>
		{:else}
			<div class="join" data-testid="ranking-join">
				<p>Sign in to join the ranking.</p>
				<a class="btn dark" href={resolve('/account')}>Sign in</a>
			</div>
		{/if}

		{#if data.count === 0}
			<p class="lede" data-testid="ranking-empty">
				{#if data.viewer?.isPublic}
					No public portfolios with a saved portfolio yet.
				{:else}
					No public portfolios yet. Make yours public on your <a href={resolve('/account')}>account page</a> to start the
					ranking.
				{/if}
			</p>
		{:else}
			<figure class="hist">
				{#if me}<span class="you-label" style:left="{pct(me.wattsPer1000Eur)}%">You</span>{/if}
				<svg viewBox="0 0 640 100" preserveAspectRatio="none" role="img" aria-label="Histogram of {data.count} public portfolios by wind and solar watts owned per 1,000 euros{me ? ', with your position marked' : ''}">
					{#each data.hist.counts as c, i (i)}
						<rect x={X0 + i * bw} y={BASE - (c / cmax) * H} width={bw - 1} height={(c / cmax) * H} fill={C.pale} />
					{/each}
					{#if me}
						<line x1={x(me.wattsPer1000Eur)} x2={x(me.wattsPer1000Eur)} y1="4" y2={BASE} stroke="var(--rust)" stroke-width="2" vector-effect="non-scaling-stroke" />
					{/if}
				</svg>
				<div class="ticks" aria-hidden="true">
					{#each ticks as t, i (t)}
						<span class:first={i === 0} class:last={i === ticks.length - 1} class:minor={i % 2 === 1} style:left="{pct(t)}%">{fmt(t)} W</span>
					{/each}
				</div>
				<SourceNote sources={data.sources} ids={data.sourceIds} market={data.marketInfo} lead="Wind and solar watts owned per €1,000 of each public portfolio." />
			</figure>

			<table data-testid="ranking-table">
				<caption class="visually-hidden">Public portfolios by wind and solar watts owned per €1,000, highest first</caption>
				<colgroup><col class="c-rank" /><col /><col class="c-mix" /><col class="c-num" /></colgroup>
				<thead>
					<tr><th scope="col">#</th><th scope="col">Name</th><th scope="col">Mix</th><th scope="col" class="num"><abbr title="Wind and solar watts owned per €1,000">W per €1k</abbr></th></tr>
				</thead>
				<tbody>
					{#each rows as r (r.entry.handle)}
						{#if r.gap}
							<tr class="gap" aria-hidden="true" data-testid="ranking-gap"><td>…</td><td colspan="3"></td></tr>
						{/if}
						<tr class:me={r.me} data-testid="ranking-row">
							<td class="rank tnum">{r.rank}</td>
							<th scope="row" class="name serif">{r.entry.handle}{r.me ? ' (you)' : ''}</th>
							<td>
								<div class="mix" role="img" aria-label={mixLabel(r.entry)}>
									{#if r.entry.mix}
										{#each AREAS as a (a)}
											<div style:width="{r.entry.mix[a]}%" style:background={GROUP_COLORS[a]}></div>
										{/each}
									{:else}
										<div style:width="100%" style:background={PRIVATE_MIX_COLOR}></div>
									{/if}
								</div>
							</td>
							<td class="num">{fmt(r.entry.wattsPer1000Eur)} W</td>
						</tr>
					{/each}
				</tbody>
			</table>
			<div class="swatches">
				{#each AREAS as a (a)}<span><i class="sw" style:background={GROUP_COLORS[a]}></i>{GROUP_LABELS[a]}</span>{/each}
				<span><i class="sw" style:background={PRIVATE_MIX_COLOR}></i>Mix kept private</span>
			</div>
		{/if}
	{/if}

	<Disclaimer />
</div>

<style>
	.page {
		padding-top: 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 8px;
	}
	/* A long explanation reads better in a column, as on /portfolio and /account. */
	.measure {
		max-width: 720px;
	}
	.you,
	.join {
		font-size: var(--t-sm);
	}
	.join {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
	}
	.hist {
		position: relative;
		margin: 16px 0 0;
	}
	svg {
		width: 100%;
		height: clamp(88px, 14vw, 140px);
		display: block;
	}
	.ticks {
		position: relative;
		height: 20px;
		margin-top: 4px;
		font-size: var(--t-xs);
		color: var(--muted);
	}
	.ticks span,
	.you-label {
		position: absolute;
		transform: translateX(-50%);
		white-space: nowrap;
	}
	.ticks .first {
		transform: none;
	}
	.ticks .last {
		transform: translateX(-100%);
	}
	@media (max-width: 480px) {
		.ticks .minor {
			display: none;
		}
	}
	.you-label {
		top: -16px;
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--rust);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		font-size: var(--t-sm);
	}
	.c-rank {
		width: 48px;
	}
	.c-mix {
		width: 40%;
	}
	.c-num {
		width: 108px;
	}
	th,
	td {
		padding: 8px 12px 8px 0;
		border-top: 1px solid var(--hair);
		text-align: left;
		vertical-align: middle;
	}
	th:last-child,
	td:last-child {
		padding-right: 0;
	}
	thead th {
		border-top: 1px solid var(--ink);
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--muted);
	}
	abbr {
		text-decoration: none;
	}
	.me {
		background: var(--mark);
	}
	.gap td {
		color: var(--muted);
		padding-top: 4px;
		padding-bottom: 4px;
	}
	.rank,
	.num {
		font-weight: 600;
	}
	.name {
		font-size: var(--t-md);
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mix {
		display: flex;
		height: 12px;
	}
	.num {
		text-align: right;
	}
	@media (max-width: 480px) {
		.c-rank {
			width: 36px;
		}
		.c-mix {
			width: 64px;
		}
		.c-num {
			width: 88px;
		}
		th,
		td {
			padding-right: 8px;
		}
	}
</style>
