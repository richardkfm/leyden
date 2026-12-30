<script lang="ts">
	import { page } from '$app/state';
	import Ref from '#lib/components/Ref.svelte';
	import { marketSourceNumber, sourceNumber } from '#lib/sources.ts';
	import { STARTING_TARGETS } from '#lib/domain/targetmix.ts';
	import { capacity, measure, num, power } from '#lib/format.ts';
	import { formatValue, LOG_FLOOR } from '#lib/domain/lenses.ts';

	let { data } = $props();

	const marketN = $derived(marketSourceNumber(data.sources));
	const companiesN = $derived(sourceNumber(data.sources, 'leyden-companies'));
	const y = $derived(data.builtYear);
	const ex = $derived(data.example);
	// Footnote links arrive through the client router, which does not set :target, so the hash is read here.
	const hit = (n: number) => page.url.hash === `#src-${n}`;
</script>

<svelte:head>
	<title>Sources and methods · Leyden</title>
</svelte:head>

<div class="page">
	<section id="sources" aria-labelledby="sources-title">
		<div class="head">
			<p class="kicker">Sources and methods</p>
			<h1 id="sources-title" class="serif page-title">Where the numbers come from</h1>
			<p class="lede">
				Every figure on Leyden comes from one of these datasets. The numbers in brackets next to a chart or figure point to
				an entry here.
			</p>
			<nav class="index" aria-label="On this page" data-testid="sources-index">
				<a href="#methods">Methods</a>
				{#each data.groups as g (g.id)}{#if g.sources.length}<a href="#{g.id}">{g.title}</a>{/if}{/each}
				<a href="#market-data">Market data</a>
			</nav>
		</div>

		<!-- The methods are the case for trusting the figures, so they come first, full width; the list is for reference. -->
		<section id="methods" class="methods rule" aria-labelledby="methods-title">
			<h2 id="methods-title" class="serif">Methods</h2>
			<p>
				Built is installed renewable capacity at the end of {y}. Added is the change from the end of {y - 1}, net of
				retirements; a few countries retired more than they added. Demand is the change in electricity demand from {y - 1}
				to {y}.
			</p>
			<p>
				On the globe, Built and Added colours use a log scale, with everything at or below {formatValue(LOG_FLOOR, 'GW')} in the lowest colour.
				Demand colours are clipped to the 2nd and 98th percentile. Countries without data are hatched. Planned, Batteries and
				Gap have no free country-level dataset yet and show no data.
			</p>
			<p>
				Which companies are listed and where they are active comes from their annual reports.<Ref n={[companiesN]} />
			</p>

			<h3 id="methods-lookthrough" class="serif">Look-through and ranking</h3>
			<p>
				Look-through turns money into watts. Your stake in a company is the amount you hold divided by the company’s
				market value, in the same currency; amounts in other currencies are converted at ECB reference rates. Where the
				market data provider gives no market value, it is all shares the company has issued, from its report, times the
				price of the share Leyden lists, also when another class trades elsewhere at another price. Amounts
				count as entered and do not follow share prices: when a company’s market value falls, the same amount is a bigger
				stake, so your owned watts and your value in the ranking rise. Your
				share of a figure is that stake times the figure, as the company’s own report gives it. Owned capacity is wind and
				solar only: hydro, geothermal and bioenergy are left out, while the 2030 target and the per-person benchmark
				include them. Figures count as reported. A tag on company pages and holding lines says when the report states a basis: consolidated (it
				includes partners’ shares, so it can overstate a holder’s share), pro rata (the company’s own share) or a
				lower bound (the report says “more than”). A fund’s line says “partly” when only some of its holdings’ figures
				have that basis.
			</p>
			{#if ex}
				{@const r = ex.result}
				<div class="example" data-testid="lookthrough-example">
					<div class="cards">
						<div class="card rule">
							<h4 class="kicker">An owner</h4>
							<p>
								Suppose your holding is one millionth of {ex.owner.name}: Leyden works out that share from the amount you
								enter and the company’s market value. {ex.owner.name} owns
								{capacity(ex.owner.ownedGw)} of wind and solar,<Ref n={[ex.owner.ownedN]} /> so your share is
								{power(r.owner.ownedW)} of owned wind and solar. Its {capacity(ex.owner.pipelineGw)}
								pipeline<Ref n={[ex.owner.pipelineN]} /> gives {power(r.owner.pipelineW)} of pipeline, shown on its own.
							</p>
						</div>
						<div class="card rule">
							<h4 class="kicker">A maker</h4>
							<p>
								Makers report what they ship in a year, not what they own. One millionth of {ex.maker.name}, which sold
								{capacity(ex.maker.shippedGw)} of modules in a year,<Ref n={[ex.maker.shippedN]} /> is
								{power(r.maker.shippedWPerYear)} shipped a year. Owned capacity and makers’ yearly shipments are shown
								separately and never added: the same panel would otherwise count twice, once when it is made and once when
								it is owned.
							</p>
						</div>
						<div class="card rule">
							<h4 class="kicker">A fund</h4>
							<p>
								Funds are looked through by holding weight. {ex.maker.name} is {num(ex.fund.weight * 100, 2)}% of
								{ex.fund.ticker},<Ref n={[ex.fund.n]} /> so every euro in {ex.fund.ticker} counts as
								{num(ex.fund.weight * 100, 2)} cents held in {ex.maker.name}. Only holdings that Leyden lists and that have a
								market value are looked through; each fund page says what share of the fund that is.
							</p>
						</div>
					</div>
					<p>
						<strong>Holdings that add nothing.</strong> The portfolio lists what each holding adds, or why it adds 0 W:
						it is not one of the companies Leyden lists; there is no price for its exchange, no data for it yet, or no
						market value; no sourced figure has been found; or its kind of company builds no
						generation or storage (grid). A listed holding without a market value adds no watts but still counts in the
						share of the portfolio in the transition, in the mix by area and in the regions, which need only the amount.
					</p>
					<p>
						<strong>The ranking</strong> compares watts of owned wind and solar per €1,000 of the whole portfolio entered,
						holdings outside the transition included, so the size of a portfolio does not show: the owned watts of all
						holdings, divided by the portfolio’s value in thousands of euros. Makers’ shipments do not count. Watts per
						€1,000 is higher for companies whose shares are cheap compared with what they own, for example because they
						carry more debt or their price has fallen: it measures capacity per euro, not value for money.
						<strong>The per-person benchmark</strong> also uses owned wind and solar:
						the {measure(ex.perPerson.targetTw, 'TW')} target<Ref n={[ex.perPerson.targetN]} /> shared among
						{measure(ex.perPerson.population / 1e9, 'billion')} people<Ref n={[ex.perPerson.populationN]} /> is about
						{power(ex.perPerson.w)} each. The target and the benchmark count all renewables, hydro, geothermal and
						bioenergy included, so they are wider than the wind and solar they are compared with.
					</p>
					<p>
						<strong>Regions.</strong> The split by region shares out the amount in each company by the figures its report
						gives by country. {ex.split.name} delivered {capacity(ex.split.usGw)} of its {capacity(ex.split.totalGw)} in
						the year to the United States,<Ref n={[ex.split.n]} /> so {num((ex.split.usGw / ex.split.totalGw) * 100)}% of a
						{ex.split.name} holding counts there. Funds are split by their issuer’s country weights. What a report does not
						assign to a country, and every company whose report names no country, shows as “Not split by country”.
					</p>
				</div>
			{/if}
			<p>
				The target mix on the portfolio page shows equal shares, {STARTING_TARGETS.sol}% for each of the five areas,
				until you set your own. They are neutral starting values, not a recommendation.
			</p>
		</section>

		<div class="list rule">
			{#each data.groups as g (g.id)}
				{#if g.sources.length}
					<h2 class="group" id={g.id}>{g.title}</h2>
					<ol>
						{#each g.sources as s (s.id)}
							<li id="src-{s.n}" class:hit={hit(s.n)}>
								<span class="n">[{s.n}]</span>
								<div>
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external source link -->
									<a class="title" href={s.url} rel="external">{s.publisher}, {s.title}</a>
									<p class="meta">
										{s.usedFor}. Published {s.year}.
										<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external licence link -->
										<a href={s.licenceUrl} rel="external">{s.licence}</a>.
									</p>
								</div>
							</li>
						{/each}
					</ol>
				{/if}
			{/each}
			<h2 class="group" id="market-data">Market data</h2>
			<ol>
				<li id="src-{marketN}" class:hit={hit(marketN)} data-testid="src-market">
					<span class="n">[{marketN}]</span>
					<div>
						<p class="title">{data.marketInfo.provider}</p>
						<p class="meta">
							Prices, analyst ratings and targets and market values{data.marketInfo.projection2030 ? ', and 2030 projections' : ''}.
							{#if !data.marketInfo.mock}Where it gives no market value, Leyden multiplies the shares a company has issued, from its report, by the share price. On exchanges it does not cover, the price comes from iShares holdings files the site’s maintainer has added.{/if}
							{#if data.marketInfo.mock}These figures are generated so the pages can be tried out. They are not real and are labelled as mock wherever they appear.{/if}
							{#if data.marketInfo.capacityMock}Company capacity, pipeline, storage, plans and fund holdings are generated for now, not real, and labelled as mock wherever they appear.{/if}
						</p>
					</div>
				</li>
			</ol>
		</div>
	</section>
</div>

<style>
	#sources {
		padding: 24px 0 0;
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	.head {
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-width: 760px;
	}
	/* The in-page index: a row of links, each a 44 px target. */
	.index {
		display: flex;
		flex-wrap: wrap;
		gap: 0 16px;
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.index a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.methods,
	.list {
		border-top-width: 3px;
		padding-top: 24px;
		scroll-margin-top: 16px;
	}
	.methods {
		display: flex;
		flex-direction: column;
		gap: 16px;
		font-size: var(--t-md);
		line-height: 1.55;
		color: var(--ink-2);
	}
	.methods > p,
	.methods h3,
	.example > p {
		max-width: 68ch;
	}
	.methods h2 {
		font-size: var(--t-xl);
		color: var(--ink);
	}
	.methods h3 {
		font-size: var(--t-lg);
		color: var(--ink);
		padding-top: 8px;
		scroll-margin-top: 24px;
	}
	.methods strong {
		color: var(--ink);
	}
	.example {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	/* The three worked examples side by side on wide screens. */
	.cards {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 16px 32px;
	}
	.card {
		padding-top: 12px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.card .kicker {
		margin: 0;
		color: var(--ink);
	}
	@media (max-width: 800px) {
		.cards {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.list {
		max-width: 860px;
	}
	.list ol {
		list-style: none;
		margin: 0 0 24px;
		padding: 0;
		font-size: var(--t-sm);
	}
	.group {
		font: 600 var(--t-lg) / 1.3 var(--serif);
		padding-bottom: 8px;
		scroll-margin-top: 16px;
	}
	.list li {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr);
		gap: 8px;
		padding: 8px 0;
		border-top: 1px solid var(--hair);
		scroll-margin-top: 24px;
	}
	/* The entry a footnote link jumped to. */
	.list li.hit {
		background: var(--mark);
		box-shadow: -8px 0 0 var(--mark), 8px 0 0 var(--mark);
	}
	.n {
		color: var(--muted);
		padding-top: 4px;
	}
	/* Titles read as headings: underlined on hover only, with a taller tap area. */
	.title {
		font-weight: 600;
	}
	a.title {
		display: inline-block;
		padding-block: 4px;
		text-decoration: none;
	}
	a.title:hover {
		text-decoration: underline;
	}
	p.title {
		padding-block: 4px;
	}
</style>
