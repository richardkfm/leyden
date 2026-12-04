<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Globe from '#lib/components/Globe.svelte';
	import MixSection from '#lib/components/MixSection.svelte';
	import PaceSection from '#lib/components/PaceSection.svelte';
	import { describeLens, domain, formatValue, legendEnds, LENSES, mix, NO_DATA_FILL, scale, type LensKey } from '#lib/domain/lenses.ts';
	import { marketSourceNumber } from '#lib/data.ts';
	import { own } from '#lib/own.ts';

	let { data } = $props();

	let lensKey: LensKey = $state('built');
	// A string, so it only changes when the search parameter does, not on hash changes such as #src-1.
	const urlCountry = $derived(page.url.searchParams.get('country'));
	let selected = $state(untrack(() => (own(data.countries, urlCountry) ? urlCountry! : '156')));
	// Links such as /?country=276#map (from a company page) select that country.
	$effect(() => {
		const c = urlCountry;
		if (c && own(data.countries, c)) untrack(() => (selected = c));
		// An unknown code would leave a shared link claiming a country the page does not show.
		else if (c !== null)
			// The path comes from resolve(); only the in-page anchor (#pace) is kept from the current address.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			untrack(() => replaceState(resolve('/') + page.url.hash, page.state));
	});
	/** Selects a country and records it in the URL (replacing the entry), so a reload or shared link keeps it. */
	function choose(id: string) {
		if (!own(data.countries, id)) return;
		selected = id;
		if (urlCountry !== id) replaceState(resolve(`/?country=${id}${page.url.hash}`), page.state);
	}

	const lens = $derived(LENSES.find((l) => l.key === lensKey)!);
	const all = $derived(Object.values(data.countries));
	const srcNum = (id: string) => data.sources.find((s) => s.id === id)?.n;
	const marketN = $derived(marketSourceNumber(data.sources));

	const valuesFor = (key: LensKey) => all.flatMap((c) => (c.values[key] ? [c.values[key].value] : []));
	// Layers with sourced data first; the ones without stay, muted and marked, after them.
	const lensButtons = $derived(
		LENSES.map((l) => ({ ...l, empty: valuesFor(l.key).length === 0 })).sort((a, b) => Number(a.empty) - Number(b.empty))
	);
	const lensValues = $derived(valuesFor(lensKey));
	const hasData = $derived(lensValues.length > 0);
	const dom = $derived(domain(lensValues, lens.log));

	// $derived.by reads the layer state here, so a layer change yields a new function and the globe redraws.
	const fillFor = $derived.by(() => {
		const key = lensKey, L = lens, [lo, hi] = dom;
		return (id: string) => {
			const d = own(data.countries, id)?.values[key];
			return d ? mix(L.lo, L.hi, scale(d.value, lo, hi, L.log)) : NO_DATA_FILL;
		};
	});
	const describe = $derived.by(() => {
		const key = lensKey, L = lens;
		return (id: string) => {
			const d = own(data.countries, id)?.values[key];
			return d ? L.label + ': ' + formatValue(d.value, L.unit) : 'No data';
		};
	});
	const nameFor = (id: string) => own(data.countries, id)?.name;
	const yearOf = (key: LensKey) => all.find((c) => c.values[key])?.values[key]?.year;
	const lensDesc = $derived(describeLens(lens, yearOf(lensKey)));
	const ends = $derived(legendEnds(dom, lens));
	const legendBg = $derived(`linear-gradient(90deg, ${mix(lens.lo, lens.hi, 0)}, ${mix(lens.lo, lens.hi, 1)})`);

	const country = $derived(own(data.countries, selected));
	const rows = $derived(
		LENSES.map((l) => {
			const d = country?.values[l.key];
			const max = Math.max(0, ...valuesFor(l.key).map(Math.abs));
			return {
				label: l.label,
				val: d ? formatValue(d.value, l.unit) : 'No data',
				// Net retirements (negative Added) draw no bar; the figure itself shows the sign.
				w: d && max && d.value > 0 ? Math.max(2, (d.value / max) * 100) : 0,
				col: mix(l.lo, l.hi, 1)
			};
		})
	);
	const activeHere = $derived(data.companies.filter((c) => c.group !== 'fund' && c.countries.includes(selected)));
	const options = $derived([...all].sort((a, b) => a.name.localeCompare(b.name)));

	const layerSources = $derived(
		[...new Set(all.flatMap((c) => c.values[lensKey]?.sourceId ?? []))]
			.map((id) => data.sources.find((s) => s.id === id)!)
			.filter(Boolean)
	);
	const builtTw = $derived(data.world.built.value.toFixed(2));
	const targetTw = $derived(data.world.target.value);
	const targetYear = $derived(data.world.target.year);
	const builtYear = $derived(data.world.built.year);
</script>

<div class="page">

	<section id="map" aria-labelledby="hero-title">
		<div class="copy">
			<p class="kicker" style:color="var(--accent)">The {targetYear} target</p>
			<h1 id="hero-title" class="serif">
				The world built {builtTw} terawatts of renewables. It needs {targetTw} by {targetYear}.
				<sup><a href="#src-{srcNum(data.world.built.sourceId)}" aria-label="Source {srcNum(data.world.built.sourceId)}">{srcNum(data.world.built.sourceId)}</a>,
					<a href="#src-{srcNum(data.world.target.sourceId)}" aria-label="Source {srcNum(data.world.target.sourceId)}">{srcNum(data.world.target.sourceId)}</a></sup>
			</h1>
			<p class="serif lede">
				Spin the globe to see where demand is rising, what is built and what was added last year. Select a country for details.
			</p>
			<div class="lenses js-only" role="group" aria-label="Map layer">
				{#each lensButtons as l (l.key)}
					<button
						class="btn"
						class:on={l.key === lensKey}
						class:empty={l.empty}
						aria-pressed={l.key === lensKey}
						onclick={() => (lensKey = l.key)}
					>
						{l.label}
						{#if l.empty}<span class="nd">No data yet</span>{/if}
					</button>
				{/each}
			</div>
			<div class="legend" data-testid="legend">
				<p class="meta strong">{lensDesc}</p>
				{#if hasData}
					<div class="ramp" style:background={legendBg}></div>
					<div class="meta ends"><span>{ends[0]}</span><span>{ends[1]}</span></div>
				{:else}
					<p class="meta">No free, sourced dataset for this layer yet, so no country is coloured. See <a href="#sources">Sources</a>.</p>
				{/if}
			</div>

			<div class="rule panel">
				<div class="panel-head">
					<h2 class="serif" data-testid="selected-name">{country?.name ?? 'No data'}</h2>
					<!-- A plain GET form, so the country list also works without JavaScript. -->
					<form method="get" class="pick" data-sveltekit-keepfocus data-sveltekit-noscroll>
						<select name="country" value={selected} aria-label="Choose a country" onchange={(e) => choose(e.currentTarget.value)}>
							{#each options as c (c.isoNum)}
								<option value={c.isoNum}>{c.name}</option>
							{/each}
						</select>
						<noscript><button class="btn" type="submit">Show</button></noscript>
					</form>
				</div>
				{#each rows as r (r.label)}
					<div class="row">
						<span class="label">{r.label}</span>
						<div class="bar"><div style:width="{r.w}%" style:background={r.col}></div></div>
						<strong class="val" class:none={r.val === 'No data'}>{r.val}</strong>
					</div>
				{/each}
				<p class="meta">Every value is sourced. Layers without a free dataset show “No data”.</p>
			</div>
		</div>

		<!-- Outside .copy so that on phones it sits below the globe and a change in its height never moves the globe. -->
		<div class="hair chips" data-testid="active-here">
			<span class="kicker">Listed companies active here</span>
			{#each activeHere as c (c.ticker)}
				<a class="chip" href={resolve('/companies/[ticker]', { ticker: c.ticker })}>{c.name}</a>
			{:else}
				<span class="meta">None of the companies Leyden lists.</span>
			{/each}
		</div>

		<div class="visual">
			<noscript>
				<p class="no-js">The globe, its map layers and the growth slider need JavaScript. The country figures, the charts with their tables and all sources below work without it.</p>
			</noscript>
			<Globe {fillFor} {describe} {nameFor} {selected} onselect={choose} />
			<p class="meta note" data-testid="layer-source">
				<span class="js-only">Drag to turn.</span> Map: Natural Earth [{srcNum('natural-earth')}].
				{#if layerSources.length}
					Layer data: {#each layerSources as s, i (s.id)}{i ? ', ' : ''}<a href="#src-{s.n}">{s.publisher} [{s.n}]</a>{/each}
				{:else}
					No layer data.
				{/if}
			</p>
		</div>
	</section>

	<PaceSection history={data.history} target={data.world.target} sources={data.sources} />

	<p class="serif bridge" data-testid="portfolio-bridge">
		How much of this do you own? <a href={resolve('/portfolio')}>Enter a portfolio</a>.
		{data.user ? 'Signed in, it is saved to your account, readable only by you.' : 'Signed out, nothing leaves your browser.'}
	</p>

	<MixSection world={data.world} sources={data.sources} />

	<section id="sources" class="rule" aria-labelledby="sources-title">
		<p class="kicker">Sources and methods</p>
		<h2 id="sources-title" class="serif">Where the numbers come from</h2>
		<p class="meta">
			Built is installed renewable capacity at the end of {builtYear}. Added is the change from the end of {builtYear - 1},
			net of retirements; a few countries retired more than they added. Demand is the change in electricity demand from
			{builtYear - 1} to {builtYear}. Built and Added colours use a log scale, with everything at or below 0.1 GW in the lowest
			colour. Demand colours are clipped to the 2nd and 98th percentile. Planned, Batteries and Gap have no free
			country-level dataset yet and show no data. Data refreshed with <code>npm run fetch-data</code>.
		</p>
		<ol>
			{#each data.sources as s (s.id)}
				<li id="src-{s.n}">
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external source link -->
					<a href={s.url} rel="external">{s.publisher}, {s.title}</a>, {s.year}. {s.usedFor}.
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external licence link -->
					<a href={s.licenceUrl} rel="external">{s.licence}</a>.
				</li>
			{/each}
			<li id="src-{marketN}" data-testid="src-market">
				Market data: {data.marketInfo.provider}, for prices, analyst ratings and targets, market values, company plans, fund
				holdings and 2030 projections.
				{#if data.marketInfo.mock}These figures are generated so the pages can be tried out. They are not real and are labelled as mock wherever they appear.{/if}
			</li>
		</ol>
		<p class="meta">Which companies are listed and where they are active comes from their annual reports [{srcNum('leyden-companies')}].</p>
	</section>
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 24px;
	}

	#map {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
		grid-template-areas: 'copy visual' 'chips visual';
		grid-template-rows: auto 1fr;
		gap: 10px 48px;
		align-items: start;
		background: var(--night);
		color: var(--night-ink);
		margin: 0 calc(50% - 50vw);
		padding: 40px max(24px, calc(50vw - 600px)) 36px;
	}
	#map .meta {
		color: var(--night-muted);
	}
	#map .meta.strong {
		color: var(--night-ink);
		font-weight: 600;
	}
	#map .kicker {
		color: var(--night-ink);
	}
	#map .rule {
		border-color: var(--night-rule);
	}
	#map a {
		color: #bfd3e6;
	}
	.copy {
		grid-area: copy;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.visual {
		grid-area: visual;
		min-width: 0;
	}
	@media (max-width: 879px) {
		#map {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'copy' 'visual' 'chips';
			grid-template-rows: auto;
			row-gap: 24px;
		}
	}
	h1 {
		font-size: clamp(32px, 4.4vw, 50px);
		font-weight: 600;
		line-height: 1.06;
		letter-spacing: -0.015em;
	}
	h1 sup {
		font-family: var(--sans);
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0;
		vertical-align: super;
		white-space: nowrap;
	}
	/* Bigger tap area without changing the text's width. */
	h1 sup a {
		position: relative;
	}
	h1 sup a::after {
		content: '';
		position: absolute;
		inset: -6px -8px;
	}
	.lede {
		font-size: 19px;
		line-height: 1.4;
		color: #c9d2dc;
	}
	.lenses {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.lenses .btn {
		background: transparent;
		color: var(--night-ink);
		border-color: var(--night-rule);
	}
	.lenses .btn.on {
		background: var(--night-ink);
		color: var(--night);
		border-color: var(--night-ink);
	}
	.lenses .btn.empty {
		color: var(--night-muted);
		border-style: dashed;
		border-color: var(--night-rule);
		font-weight: 400;
	}
	.lenses .btn.empty.on {
		color: var(--night);
	}
	.nd {
		font-size: 11px;
	}
	/* On phones the dashed border alone marks these layers, so the switcher stays on two rows; screen readers still hear it. */
	@media (max-width: 480px) {
		.nd {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	.ramp {
		height: 10px;
		margin: 6px 0 4px;
	}
	.ends {
		display: flex;
		justify-content: space-between;
	}
	.panel {
		padding-top: 14px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.panel-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
		flex-wrap: wrap;
	}
	.pick {
		display: flex;
		gap: 6px;
	}
	#map .no-js {
		color: var(--night-muted);
		padding-bottom: 12px;
	}
	.panel-head h2 {
		font-size: 28px;
		font-weight: 600;
	}
	select {
		/* 16px keeps iOS Safari from zooming in on focus. */
		font: 16px var(--sans);
		min-height: 44px;
		max-width: 200px;
		background: transparent;
		color: var(--night-ink);
		border: 1px solid var(--night-rule);
		border-radius: 3px;
		padding: 0 8px;
	}
	select option {
		color: var(--ink);
	}
	.row {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr) 128px;
		gap: 10px;
		align-items: center;
		font-size: 13px;
	}
	.label {
		font-weight: 600;
	}
	.bar {
		height: 8px;
		background: var(--night-bar);
	}
	.bar div {
		height: 8px;
	}
	.val {
		text-align: right;
	}
	.val.none {
		font-weight: 400;
		color: var(--night-muted);
	}
	.note {
		text-align: center;
	}
	.chips {
		grid-area: chips;
		padding-top: 10px;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
	}
	.chips .kicker {
		margin-right: 6px;
	}
	#map a.chip {
		font-size: 13px;
		font-weight: 600;
		padding: 0 10px;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		border: 1px solid #3e5670;
		border-radius: 3px;
		text-decoration: none;
	}

	.bridge {
		font-size: 19px;
		padding: 0 0 32px;
	}
	.bridge a {
		font-weight: 600;
	}
	/* The 3px rule spans the page, as on #pace and #mix; the text keeps a 760px measure. */
	#sources {
		border-top-width: 3px;
		padding: 20px 0 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	#sources > * {
		max-width: 760px;
	}
	#sources h2 {
		font-size: 32px;
		font-weight: 600;
	}
	#sources ol {
		margin: 0;
		padding-left: 22px;
		font-size: 14px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	@media (max-width: 480px) {
		.row {
			grid-template-columns: 80px minmax(0, 1fr) 112px;
		}
	}
</style>
