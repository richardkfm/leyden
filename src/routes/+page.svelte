<script lang="ts">
	import Globe from '#lib/components/Globe.svelte';
	import { domain, formatValue, LENSES, mix, NO_DATA_FILL, scale, type LensKey } from '#lib/domain/lenses.ts';

	let { data } = $props();

	let lensKey: LensKey = $state('built');
	let selected = $state('156');

	const lens = $derived(LENSES.find((l) => l.key === lensKey)!);
	const all = $derived(Object.values(data.countries));
	const srcNum = (id: string) => data.sources.find((s) => s.id === id)?.n;

	const valuesFor = (key: LensKey) => all.flatMap((c) => (c.values[key] ? [c.values[key].value] : []));
	const lensValues = $derived(valuesFor(lensKey));
	const hasData = $derived(lensValues.length > 0);
	const dom = $derived(domain(lensValues, lens.log));

	const fillFor = $derived((id: string) => {
		const d = data.countries[id]?.values[lensKey];
		return d ? mix(lens.lo, lens.hi, scale(d.value, dom[0], dom[1], lens.log)) : NO_DATA_FILL;
	});
	const describe = $derived((id: string) => {
		const d = data.countries[id]?.values[lensKey];
		return d ? lens.label + ': ' + formatValue(d.value, lens.unit) : 'No data';
	});
	const legendBg = $derived(`linear-gradient(90deg, ${mix(lens.lo, lens.hi, 0)}, ${mix(lens.lo, lens.hi, 1)})`);

	const country = $derived(data.countries[selected]);
	const rows = $derived(
		LENSES.map((l) => {
			const d = country?.values[l.key];
			const max = Math.max(0, ...valuesFor(l.key).map(Math.abs));
			return {
				label: l.label,
				val: d ? formatValue(d.value, l.unit) : 'No data',
				w: d && max ? Math.max(2, (Math.abs(d.value) / max) * 100) : 0,
				col: mix(l.lo, l.hi, 1)
			};
		})
	);
	const options = $derived([...all].sort((a, b) => a.name.localeCompare(b.name)));

	const layerSources = $derived(
		[...new Set(all.flatMap((c) => c.values[lensKey]?.sourceId ?? []))]
			.map((id) => data.sources.find((s) => s.id === id)!)
			.filter(Boolean)
	);
	const builtTw = $derived(data.world.built.value.toFixed(2));
	const targetTw = $derived(data.world.target.value);
</script>

<div class="page">
	<header>
		<div class="strip">
			<span>{data.today}</span>
			<span>Open data. Informational only, not investment advice</span>
		</div>
		<div class="serif title">Leyden</div>
		<nav class="rule" aria-label="Sections">
			<a href="#map">World</a>
			<a href="#sources">Sources</a>
		</nav>
	</header>

	<section id="map" aria-labelledby="hero-title">
		<div class="copy">
			<p class="kicker" style:color="var(--accent)">The 2030 target</p>
			<h1 id="hero-title" class="serif">
				The world built {builtTw} terawatts of renewables. It needs {targetTw} by 2030.
				<sup><a href="#src-{srcNum(data.world.built.sourceId)}" aria-label="Source {srcNum(data.world.built.sourceId)}">{srcNum(data.world.built.sourceId)}</a>,
					<a href="#src-{srcNum(data.world.target.sourceId)}" aria-label="Source {srcNum(data.world.target.sourceId)}">{srcNum(data.world.target.sourceId)}</a></sup>
			</h1>
			<p class="serif lede">
				Spin the globe to see where demand is rising, what is built and what was added last year. Select a country for details.
			</p>
			<div class="lenses" role="group" aria-label="Map layer">
				{#each LENSES as l (l.key)}
					<button class="btn" class:on={l.key === lensKey} aria-pressed={l.key === lensKey} onclick={() => (lensKey = l.key)}>{l.label}</button>
				{/each}
			</div>
			<div class="legend" data-testid="legend">
				<p class="meta strong">{lens.desc}</p>
				{#if hasData}
					<div class="ramp" style:background={legendBg}></div>
					<div class="meta ends"><span>{formatValue(dom[0], lens.unit)}</span><span>{formatValue(dom[1], lens.unit)}</span></div>
				{:else}
					<p class="meta">No free, sourced dataset for this layer yet, so no country is coloured. See <a href="#sources">Sources</a>.</p>
				{/if}
			</div>

			<div class="rule panel">
				<div class="panel-head">
					<h2 class="serif" data-testid="selected-name">{country?.name ?? 'No data'}</h2>
					<label class="meta pick">
						<span class="visually-hidden">Choose a country</span>
						<select bind:value={selected} aria-label="Choose a country">
							{#each options as c (c.isoNum)}
								<option value={c.isoNum}>{c.name}</option>
							{/each}
						</select>
					</label>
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

		<div class="visual">
			<Globe {fillFor} {describe} {selected} onselect={(id) => (selected = id)} />
			<p class="meta note" data-testid="layer-source">
				Drag to turn. Map: Natural Earth [{srcNum('natural-earth')}].
				{#if layerSources.length}
					Layer data: {#each layerSources as s, i (s.id)}{i ? ', ' : ''}<a href="#src-{s.n}">{s.publisher} [{s.n}]</a>{/each}
				{:else}
					No layer data.
				{/if}
			</p>
		</div>
	</section>

	<section id="sources" aria-labelledby="sources-title">
		<p class="kicker">Sources and methods</p>
		<h2 id="sources-title" class="serif">Where the numbers come from</h2>
		<p class="meta">
			Built is installed renewable capacity at the end of 2025. Added is the change from the end of 2024, net of
			retirements. Demand is the change in electricity demand from 2024 to 2025. Planned, Batteries and Gap have no free
			country-level dataset yet and show no data. Data refreshed with <code>npm run fetch-data</code>.
		</p>
		<ol>
			{#each data.sources as s (s.id)}
				<li id="src-{s.n}">
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external source link -->
					<a href={s.url} rel="external">{s.publisher}, {s.title}</a>, {s.year}. {s.usedFor}. {s.licence}.
				</li>
			{/each}
		</ol>
	</section>

	<footer class="hair meta">
		Leyden is free software under the GNU AGPL v3. Informational only: nothing here is a recommendation to buy or sell.
	</footer>
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 24px 56px;
	}
	header {
		text-align: center;
		padding-top: 22px;
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 4px 16px;
		font-size: 12px;
		color: var(--muted);
	}
	.title {
		font-size: clamp(38px, 6vw, 60px);
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.1;
		padding: 10px 0 14px;
	}
	nav {
		border-bottom: 3px double var(--ink);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 28px;
		font-size: 13px;
		font-weight: 600;
	}
	nav a {
		padding: 12px 0;
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}

	#map {
		display: flex;
		flex-wrap: wrap;
		gap: 32px 48px;
		align-items: flex-start;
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
		flex: 1 1 360px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.visual {
		flex: 1.25 1 420px;
		min-width: 0;
	}
	h1 {
		font-size: clamp(32px, 4.4vw, 50px);
		font-weight: 600;
		line-height: 1.06;
		letter-spacing: -0.015em;
	}
	h1 sup {
		font-family: var(--sans);
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0;
		vertical-align: super;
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
	.panel-head h2 {
		font-size: 28px;
		font-weight: 600;
	}
	select {
		font: 13px var(--sans);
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

	#sources {
		padding: 48px 0 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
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
	footer {
		padding-top: 16px;
	}

	@media (max-width: 480px) {
		.row {
			grid-template-columns: 80px minmax(0, 1fr) 112px;
		}
	}
</style>
