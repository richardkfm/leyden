<script lang="ts">
	import { resolve } from '$app/paths';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import { AREA_COLOUR, AREA_LABEL, PRIVATE_MIX_COLOUR } from '#lib/area-style.ts';
	import { AREAS } from '#lib/domain/lookthrough.ts';
	import { competitionRanks, type PublicRankingEntry } from '#lib/domain/ranking.ts';

	let { data } = $props();

	const W = 620, X0 = 10, BASE = 100, H = 92;
	const cmax = $derived(Math.max(1, ...data.hist.counts));
	const bw = $derived(W / data.hist.counts.length);
	const x = (v: number) => X0 + (Math.min(v, data.hist.max) / data.hist.max) * W;
	const pct = (v: number) => (x(v) / 640) * 100;
	const ticks = $derived([0, 0.25, 0.5, 0.75, 1].map((f) => f * data.hist.max));
	const fmt = (v: number) => v.toLocaleString('en-US');

	const me = $derived(data.viewer?.entry ?? null);
	const rows = $derived.by(() => {
		// data.top is the start of the full sorted list, so ranks computed on it match the full ranking.
		const ranks = competitionRanks(data.top.map((e) => e.wattsPer1000Eur));
		const list: { rank: number; e: PublicRankingEntry; me: boolean }[] = data.top.map((e, i) => ({ rank: ranks[i], e, me: e.handle === me?.handle }));
		const st = data.viewer?.standing;
		if (me && st && !list.some((r) => r.me)) list.push({ rank: st.rank, e: me, me: true });
		return list;
	});
	const mixLabel = (e: PublicRankingEntry) =>
		e.mix ? 'Mix: ' + AREAS.map((a) => `${AREA_LABEL[a]} ${e.mix![a]}%`).join(', ') : 'Mix kept private';
</script>

<svelte:head><title>Ranking · Leyden</title></svelte:head>

<div class="page">
	<div class="head">
		<div>
			<p class="kicker">Ranking</p>
			<h1 class="serif page-title">Most clean watts per €1,000 invested</h1>
		</div>
	</div>
	<MockBanner show={data.mock} />
	<p class="meta">
		Ranks how much built clean capacity each euro owns, so no one's wealth is visible. Only public accounts with a saved
		portfolio appear. Values use the market data shown on company pages{data.mock ? ', which is mock data for now' : ''}.
	</p>

	{#if !data.enabled}
		<p class="lede" data-testid="accounts-off">Accounts are not set up on this server.</p>
	{:else}
		{#if data.viewer}
			<p class="you" data-testid="you">
				{#if me}
					{@const st = data.viewer.standing!}
					Your value: <strong>{fmt(me.wattsPer1000Eur)} W</strong>, rank {st.rank} of {data.count}{st.tiedWith
						? `, tied with ${st.tiedWith} ${st.tiedWith === 1 ? 'other' : 'others'}`
						: ''}{st.betterThanPct ? `, higher than ${st.betterThanPct}% of the other public portfolios` : ''}.
				{:else if data.viewer.isPublic}
					You are public but not ranked yet: your account has no readable saved portfolio. <a href={resolve('/account')}>Account</a>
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
				<svg viewBox="0 0 640 100" preserveAspectRatio="none" role="img" aria-label="Histogram of {data.count} public portfolios by watts per 1,000 euros{me ? ', with your position marked' : ''}">
					{#each data.hist.counts as c, i (i)}
						<rect x={X0 + i * bw} y={BASE - (c / cmax) * H} width={bw - 1} height={(c / cmax) * H} fill="#A9BED1" />
					{/each}
					{#if me}
						<line x1={x(me.wattsPer1000Eur)} x2={x(me.wattsPer1000Eur)} y1="4" y2={BASE} stroke="var(--rust)" stroke-width="2" vector-effect="non-scaling-stroke" />
					{/if}
				</svg>
				<div class="ticks" aria-hidden="true">
					{#each ticks as t, i (t)}
						<span class:first={i === 0} class:last={i === ticks.length - 1} style:left="{pct(t)}%">{fmt(t)}{t === data.hist.max ? '+ W' : ' W'}</span>
					{/each}
				</div>
				<SourceNote sources={data.sources} ids={data.sourceIds} market={data.marketInfo} lead="Built watts per €1,000 of each public portfolio." />
			</figure>

			<div class="table" data-testid="ranking-table">
				<div class="tr th" aria-hidden="true"><span>#</span><span>Name</span><span>Mix</span><span class="num">W per €1k</span></div>
				{#each rows as r (r.e.handle)}
					<div class="tr" class:me={r.me} data-testid="ranking-row">
						<span class="rank">{r.rank}</span>
						<span class="name serif">{r.e.handle}{r.me ? ' (you)' : ''}</span>
						<div class="mix" role="img" aria-label={mixLabel(r.e)}>
							{#if r.e.mix}
								{#each AREAS as a (a)}
									<div style:width="{r.e.mix[a]}%" style:background={AREA_COLOUR[a]}></div>
								{/each}
							{:else}
								<div style:width="100%" style:background={PRIVATE_MIX_COLOUR}></div>
							{/if}
						</div>
						<span class="num">{fmt(r.e.wattsPer1000Eur)} W</span>
					</div>
				{/each}
			</div>
			<div class="legend">
				{#each AREAS as a (a)}<span><i style:background={AREA_COLOUR[a]}></i>{AREA_LABEL[a]}</span>{/each}
				<span><i style:background={PRIVATE_MIX_COLOUR}></i>Mix kept private</span>
			</div>
		{/if}
	{/if}

	<Disclaimer />
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 20px 24px 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 8px;
	}
	.lede {
		font-family: var(--serif);
		font-size: 19px;
	}
	.you {
		font-size: 14px;
	}
	.join {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
		font-size: 14px;
	}
	.join .btn {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
	}
	.hist {
		position: relative;
		margin: 18px 0 0;
	}
	svg {
		width: 100%;
		height: clamp(90px, 14vw, 140px);
		display: block;
	}
	.ticks {
		position: relative;
		height: 20px;
		margin-top: 4px;
		font-size: 11px;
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
	.you-label {
		top: -16px;
		font-size: 11px;
		font-weight: 700;
		color: var(--rust);
	}
	.tr {
		display: grid;
		grid-template-columns: 36px minmax(0, 1fr) minmax(0, 1.4fr) 96px;
		gap: 12px;
		align-items: center;
		padding: 8px 0;
		border-top: 1px solid var(--hair);
	}
	.th {
		border-top: 1px solid var(--ink);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.me {
		background: #f3ebdd;
	}
	.rank {
		font-weight: 700;
	}
	.name {
		font-size: 16px;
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
		font-weight: 700;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		font-size: 12px;
		color: #333;
	}
	.legend i {
		display: inline-block;
		width: 10px;
		height: 10px;
		margin-right: 6px;
	}
	@media (max-width: 480px) {
		.tr {
			grid-template-columns: 28px minmax(0, 1fr) 64px 80px;
			gap: 8px;
		}
	}
</style>
