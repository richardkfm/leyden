<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import Globe from '#lib/components/Globe.svelte';
	import MixSection from '#lib/components/MixSection.svelte';
	import PaceSection from '#lib/components/PaceSection.svelte';
	import Ref from '#lib/components/Ref.svelte';
	import SourceNote from '#lib/components/SourceNote.svelte';
	import { METRIC_TEXT } from '#lib/domain/capacity.ts';
	import { activeInCountry } from '#lib/domain/countrysplit.ts';
	import { CAPACITY_METRICS } from '#lib/data.ts';
	import { capacity, num } from '#lib/format.ts';
	import { describeLens, domain, formatValue, legendEnds, LENSES, lensOf, mix, NO_DATA_CSS, NO_DATA_FILL, scale, type LensKey } from '#lib/domain/lenses.ts';
	import { DEFAULT_LAYER, homeQuery, parseHomeQuery, preHydrationCountry } from '#lib/home-url.ts';
	import { own } from '#lib/own.ts';
	import { sourceById, sourceHref, sourceNumber } from '#lib/sources.ts';

	let { data } = $props();

	// After a shallow navigation, page.url keeps the address the page was loaded with and the
	// address bar is in page.shallow.url; Back from another page restores it the same way.
	// A string, so the query is only parsed again when a search parameter changes, not on hash changes such as #pace.
	const search = $derived((page.shallow?.url ?? page.url).search);
	const query = $derived(parseHomeQuery(search, (iso) => !!own(data.countries, iso)));
	let lensKey: LensKey = $state(untrack(() => query.layer ?? DEFAULT_LAYER));
	let selected = $state(untrack(() => query.country ?? '156'));
	let early = preHydrationCountry();
	/** Records the country (when one was chosen) and the layer in the URL, replacing the entry, so a reload, Back or a shared link keeps them. */
	function record(country: string | null, layer: LensKey) {
		const q = homeQuery(country, layer);
		if (q === location.search) return;
		// The path comes from resolve(); only the in-page anchor (#pace) is kept from the current address.
		// eslint-disable-next-line svelte/no-navigation-without-resolve
		goto(resolve('/') + q + location.hash, { shallow: true, replace: true, state: page.state });
	}
	// Links such as /?country=276&layer=added#map (from a company page, or shared) select that country and layer.
	$effect(() => {
		const q = query;
		untrack(() => {
			const pick = early;
			early = null;
			if (pick !== selected && own(data.countries, pick)) return choose(pick!);
			if (q.country) selected = q.country;
			if (q.layer) lensKey = q.layer;
			// An unknown code would leave a shared link claiming a country or layer the page does not show.
			if (!q.clean) record(q.country, q.layer ?? DEFAULT_LAYER);
		});
	});
	function choose(id: string) {
		if (!own(data.countries, id)) return;
		selected = id;
		record(id, lensKey);
	}
	function chooseLayer(k: LensKey) {
		lensKey = k;
		record(query.country, k);
	}

	const lens = $derived(lensOf(lensKey));
	const all = $derived(Object.values(data.countries));
	const srcNum = (id: string) => sourceNumber(data.sources, id);
	const mapSource = $derived(sourceById(data.sources, 'natural-earth'));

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
	const activeHere = $derived(activeInCountry(data.companies, data.countryFigures, selected));
	const hereSources = $derived(activeHere.flatMap((a) => (a.figure ? [a.figure.sourceId] : [])));
	// Up to 8 chips show; a longer list shows 6 and folds the rest, so the hero stays about as tall as the globe.
	const shown = $derived(activeHere.length > 8 ? 6 : 8);
	const options = $derived([...all].sort((a, b) => a.name.localeCompare(b.name)));

	const layerSources = $derived(
		[...new Set(all.flatMap((c) => c.values[lensKey]?.sourceId ?? []))]
			.flatMap((id) => sourceById(data.sources, id) ?? [])
	);
	const builtTw = $derived(num(data.world.built.value, 2));
	const targetTw = $derived(data.world.target.value);
	const targetYear = $derived(data.world.target.year);
</script>

<div class="page">

	<section id="map" aria-labelledby="hero-title">
		<div class="head">
			<p class="kicker" style:color="var(--accent)">The {targetYear} target</p>
			<h1 id="hero-title" class="serif">
				The world built {builtTw} terawatts of renewables. It needs {targetTw} by {targetYear}.<Ref n={[srcNum(data.world.built.sourceId), srcNum(data.world.target.sourceId)]} />
			</h1>
			<p class="lede" data-testid="hero-lede">
				Leyden shows where renewable power is built, which <a href={resolve('/companies')}>listed companies</a> build it, and how much of it
				<a href={resolve('/portfolio')}>your portfolio</a> owns.
				<span class="label-long">Turn the globe to see where demand is rising, what is built and what was added last year; select a country for details.</span>
				<span class="label-short">Select a country below for its figures.</span>
			</p>
			<nav class="sections" aria-label="On this page" data-testid="home-index">
				<a href="#pace">Pace</a>
				<a href="#mix">Supply and demand</a>
			</nav>
		</div>

		<div class="visual">
			<noscript>
				<p class="no-js">The globe, its map layers and the growth slider need JavaScript. The country figures, the charts with their tables and the sources work without it.</p>
			</noscript>
			<Globe {fillFor} {describe} {nameFor} {selected} faceSelected={untrack(() => !!query.country)} onselect={choose} />
			<!-- Names the country a tap chose, under the globe on phones, where the panel is out of sight; announced to screen readers everywhere. -->
			<p class="caption js-only" aria-live="polite" data-testid="globe-caption">{country ? `${country.name} · ${describe(selected)}` : ''}</p>
			<p class="fine hint js-only">Drag to turn.</p>
		</div>

		<div class="controls">
			<!-- A plain GET form, so a layer pressed before the page is interactive still loads that layer. -->
			<form method="get" class="lenses js-only" role="group" aria-label="Map layer">
				{#if query.country}<input type="hidden" name="country" value={query.country} />{/if}
				{#each lensButtons as l (l.key)}
					<button
						class="btn"
						class:on={l.key === lensKey}
						class:empty={l.empty}
						aria-pressed={l.key === lensKey}
						name="layer"
						value={l.key}
						onclick={(e) => {
							e.preventDefault();
							chooseLayer(l.key);
						}}
					>
						{l.label}
						{#if l.empty}<span class="nd">No data yet</span>{/if}
					</button>
				{/each}
			</form>
			<div class="legend" data-testid="legend">
				<p class="meta strong">{lensDesc}</p>
				{#if hasData}
					<div class="ramp" style:background={legendBg}></div>
					<div class="meta ends"><span>{ends[0]}</span><span>{ends[1]}</span></div>
				{:else}
					<p class="meta">No free, sourced dataset for this layer yet, so no country is coloured. See <a href={resolve('/sources')}>Sources and methods</a>.</p>
				{/if}
				<!-- The map always has areas without data (those without an ISO code, such as Kosovo), so the key always shows. -->
				<p class="meta nodata" data-testid="legend-nodata"><span class="sw" style:background={NO_DATA_CSS}></span>No data</p>
			</div>

			<div class="rule panel">
				<div class="panel-head">
					<h2 class="serif" data-testid="selected-name">{country?.name ?? 'No data'}</h2>
					<!-- A plain GET form, so the country list also works without JavaScript. -->
					<form method="get" class="pick" data-sveltekit-reset="false" data-sveltekit-replacestate>
						<select name="country" value={selected} aria-label="Choose a country" onchange={(e) => choose(e.currentTarget.value)}>
							{#each options as c (c.isoNum)}
								<option value={c.isoNum}>{c.name}</option>
							{/each}
						</select>
						{#if lensKey !== 'built'}<input type="hidden" name="layer" value={lensKey} />{/if}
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

		<!-- After the controls in the page order, so Tab reaches the layers before the sources; under the globe on wide screens. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -- sourceHref() resolves -->
		<p class="fine note" data-testid="layer-source">
			{#if mapSource}Map: <a href={sourceHref(mapSource.n)}>{mapSource.publisher} [{mapSource.n}]</a>.{/if}
			{#if layerSources.length}
				Layer data: {#each layerSources as s, i (s.id)}{i ? ', ' : ''}<a href={sourceHref(s.n)}>{s.publisher} [{s.n}]</a>{/each}
			{:else}
				No layer data.
			{/if}
		</p>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->

		<!-- Its own grid area, so a change in its height never moves the globe. -->
		<div class="hair chips" data-testid="active-here">
			<h3 class="kicker">Listed companies active in {country?.name ?? 'this country'}</h3>
			{#snippet chip({ company: c, figure: f }: (typeof activeHere)[number])}
				<a class="chip" href={resolve('/companies/[ticker]', { ticker: c.ticker })}>{c.name}{#if f}<span class="fig">{` ${capacity(f.value, CAPACITY_METRICS[f.metric])} ${METRIC_TEXT[f.metric].short}`}</span>{/if}</a>
			{/snippet}
			{#each activeHere.slice(0, shown) as a (a.company.ticker)}
				{@render chip(a)}
			{:else}
				<span class="meta">None of the companies Leyden lists.</span>
			{/each}
			{#if activeHere.length > shown}
				<details class="more">
					<summary class="chip">{activeHere.length - shown} more companies</summary>
					<div class="more-chips">
						{#each activeHere.slice(shown) as a (a.company.ticker)}
							{@render chip(a)}
						{/each}
					</div>
				</details>
			{/if}
			{#if activeHere.length && country}
				<a class="all" href={resolve(`/companies?country=${selected}`)} data-testid="companies-here">All companies active in {country.name}, with prices →</a>
			{/if}
			{#if hereSources.length}
				<div class="here-note"><SourceNote sources={data.sources} ids={hereSources} lead="Figures in this country as each company's own report splits them; the date of each is on the company's page." /></div>
			{/if}
		</div>
	</section>

	<PaceSection history={data.history} target={data.world.target} sources={data.sources} />

	<p class="lede bridge" data-testid="portfolio-bridge">
		How much of this do you own? <a href={resolve('/portfolio')}>Enter a portfolio</a>.
		{data.user ? 'Signed in, it is saved to your account, readable only by you.' : 'Signed out, nothing leaves your browser.'}
	</p>

	<MixSection world={data.world} sources={data.sources} />

</div>

<style>
	#map {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
		/* The chips sit under the globe, so both columns end close together. */
		grid-template-areas: 'head visual' 'controls visual' 'controls note' 'controls chips';
		grid-template-rows: auto auto auto 1fr;
		gap: 16px 48px;
		align-items: start;
		background: var(--night);
		color: var(--night-ink);
		/* Full bleed; the space below keeps the next section's rule off the dark edge. */
		margin: 0 calc(50% - 50vw) 40px;
		padding: 40px max(24px, calc(50vw - 576px)) 40px;
	}
	#map .meta,
	#map .fine {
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
	#map a,
	#map :global(.source-note a) {
		color: var(--night-link);
	}
	/* SourceNote's own styles are scoped to it, so its note on the dark ground is set here. */
	#map :global(.source-note) {
		color: var(--night-muted);
	}
	.head,
	.controls {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.head {
		grid-area: head;
	}
	.controls {
		grid-area: controls;
	}
	.visual {
		grid-area: visual;
		min-width: 0;
		position: relative;
	}
	/* Phones: the headline, then the globe in the first screen, then its controls and the country, then the companies. */
	@media (max-width: 879px) {
		#map {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'head' 'visual' 'controls' 'note' 'chips';
			grid-template-rows: auto;
			row-gap: 24px;
		}
	}
	.caption {
		text-align: center;
		font-size: var(--t-sm);
		font-weight: 600;
		min-height: 1.45em;
	}
	/* Beside the globe the country panel shows the same, so there the caption is for screen readers only. */
	@media (min-width: 880px) {
		.caption {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	@media (max-width: 480px) {
		#map {
			padding: 24px 16px 32px;
		}
	}
	h1 {
		line-height: 1.08;
		letter-spacing: -0.01em;
	}
	/* The hero's footnote mark sits on the dark ground. */
	h1 :global(.ref) {
		color: var(--night-muted);
	}
	#map .lede {
		color: var(--night-ink-2);
	}
	/* The home page's own sections, which the header leaves to this index and the footer. */
	.sections {
		display: flex;
		flex-wrap: wrap;
		gap: 0 24px;
		margin-top: -8px;
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.sections a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.sections a::after {
		content: ' ↓' / '';
		white-space: pre;
	}
	.lenses {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.lenses .btn {
		background: transparent;
		color: var(--night-ink);
		border-color: var(--night-rule);
	}
	.lenses .btn:hover {
		background: var(--night-hair);
	}
	.lenses .btn.on {
		background: var(--night-ink);
		color: var(--night);
		border-color: var(--night-ink);
	}
	.lenses .btn.empty {
		color: var(--night-muted);
		border-style: dashed;
		font-weight: 400;
		gap: 4px;
	}
	.lenses .btn.empty.on {
		color: var(--night);
	}
	.nd {
		font-size: var(--t-xs);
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
		height: 8px;
		margin: 8px 0 4px;
	}
	.ends {
		display: flex;
		justify-content: space-between;
	}
	.nodata {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 4px;
	}
	.sw {
		width: 24px;
		height: 12px;
		margin: 0;
		flex: none;
		outline: 1px solid var(--night-hair);
	}
	.panel {
		padding-top: 16px;
		display: flex;
		flex-direction: column;
		gap: 8px;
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
		gap: 8px;
	}
	#map .no-js {
		color: var(--night-muted);
		padding-bottom: 12px;
	}
	select {
		max-width: 200px;
		background: transparent;
		color: var(--night-ink);
		border-color: var(--night-rule);
	}
	select option {
		color: var(--ink);
	}
	.row {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr) 128px;
		gap: 12px;
		align-items: center;
		font-size: var(--t-sm);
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
	.hint {
		text-align: center;
		padding-top: 8px;
	}
	.note {
		grid-area: note;
		text-align: center;
		/* Close under the globe and its hint, as one note. */
		margin-top: -12px;
	}
	@media (max-width: 879px) {
		.note {
			text-align: left;
			margin-top: -8px;
		}
	}
	.chips {
		grid-area: chips;
		padding-top: 12px;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}
	.chips .kicker,
	.here-note {
		flex-basis: 100%;
	}
	.chips h3 {
		font-family: var(--sans);
	}
	.all {
		flex-basis: 100%;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		width: fit-content;
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.chip .fig {
		font-weight: 400;
		opacity: 0.8;
		white-space: pre;
	}
	.more {
		flex-basis: 100%;
	}
	.more summary {
		cursor: pointer;
		list-style: none;
		width: fit-content;
	}
	.more summary::-webkit-details-marker {
		display: none;
	}
	#map .more summary {
		color: var(--night-link);
		border-color: var(--night-rule);
	}
	.more-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 8px;
	}
	#map a.chip {
		color: var(--night-link);
		border-color: var(--night-rule);
	}
	#map a.chip:hover {
		background: var(--night-hair);
	}
	.bridge {
		padding: 0 0 32px;
		color: var(--ink);
	}
	.bridge a {
		font-weight: 600;
	}

	@media (max-width: 480px) {
		.row {
			grid-template-columns: 80px minmax(0, 1fr) 112px;
		}
	}
</style>
