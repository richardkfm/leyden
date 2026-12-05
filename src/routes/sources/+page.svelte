<script lang="ts">
	import { page } from '$app/state';
	import Ref from '#lib/components/Ref.svelte';
	import { marketSourceNumber } from '#lib/data.ts';
	import { capacity, num } from '#lib/format.ts';

	let { data } = $props();

	const marketN = $derived(marketSourceNumber(data.sources));
	const companiesN = $derived(data.sources.find((s) => s.id === 'leyden-companies')?.n);
	const y = $derived(data.builtYear);
	const ex = $derived(data.example);
	// The worked example: a hypothetical €1,000 and round, hypothetical market values, with sourced capacity figures.
	const AMOUNT = 1000, OWNER_VALUE = 100e9, MAKER_VALUE = 20e9;
	const ownedW = $derived(ex ? (AMOUNT / OWNER_VALUE) * ex.owner.ownedGw * 1e9 : 0);
	const pipelineW = $derived(ex ? (AMOUNT / OWNER_VALUE) * ex.owner.pipelineGw * 1e9 : 0);
	const shippedW = $derived(ex ? (AMOUNT / MAKER_VALUE) * ex.maker.shippedGw * 1e9 : 0);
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
		</div>

		<div class="cols">
			<div class="list">
				{#each data.groups as g (g.title)}
					{#if g.sources.length}
						<h2 class="group">{g.title}</h2>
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
				<h2 class="group">Market data</h2>
				<ol>
					<li id="src-{marketN}" class:hit={hit(marketN)} data-testid="src-market">
						<span class="n">[{marketN}]</span>
						<div>
							<p class="title">{data.marketInfo.provider}</p>
							<p class="meta">
								Prices, analyst ratings and targets and market values{data.marketInfo.projection2030 ? ', and 2030 projections' : ''}.
								{#if data.marketInfo.mock}These figures are generated so the pages can be tried out. They are not real and are labelled as mock wherever they appear.{/if}
								{#if data.marketInfo.capacityMock}Company capacity, pipeline, storage, plans and fund holdings are generated for now, not real, and labelled as mock wherever they appear.{/if}
							</p>
						</div>
					</li>
				</ol>
			</div>

			<div class="methods">
				<h2 class="serif">Methods</h2>
				<p class="meta">
					Built is installed renewable capacity at the end of {y}. Added is the change from the end of {y - 1}, net of
					retirements; a few countries retired more than they added. Demand is the change in electricity demand from {y - 1}
					to {y}.
				</p>
				<p class="meta">
					On the globe, Built and Added colours use a log scale, with everything at or below 0.1 GW in the lowest colour.
					Demand colours are clipped to the 2nd and 98th percentile. Planned, Batteries and Gap have no free country-level
					dataset yet and show no data.
				</p>
				<p class="meta">
					Which companies are listed and where they are active comes from their annual reports.<Ref n={[companiesN]} />
				</p>

				<h3 id="methods-lookthrough" class="serif">Look-through and ranking</h3>
				<p class="meta">
					Look-through turns money into watts. Your stake in a company is the amount you hold divided by the company’s
					market value, in the same currency; amounts in other currencies are converted at ECB reference rates. Your
					share of what the company built is that stake times its capacity, as its own report gives it.
				</p>
				{#if ex}
					<div class="example" data-testid="lookthrough-example">
						<p class="meta">
							<strong>An owner.</strong> Say you hold €1,000 of {ex.owner.name}, and its market value is €100 billion (a
							round, hypothetical figure; Leyden uses the market data provider’s). Your stake is €1,000 ÷ €100 billion,
							1 in 100 million. {ex.owner.name} owns {capacity(ex.owner.ownedGw)} of wind and solar,<Ref n={[ex.owner.ownedN]} />
							so your share is {num(ownedW)} W of owned capacity. Its {capacity(ex.owner.pipelineGw)} pipeline<Ref n={[ex.owner.pipelineN]} />
							gives {num(pipelineW)} W of pipeline, shown on its own.
						</p>
						<p class="meta">
							<strong>A maker.</strong> Makers report what they ship in a year, not what they own. €1,000 of {ex.maker.name}
							at a market value of €20 billion (again hypothetical) is 1 in 20 million; {ex.maker.name} sold
							{capacity(ex.maker.shippedGw)} of modules in a year,<Ref n={[ex.maker.shippedN]} /> so your share is {num(shippedW)} W
							shipped a year. Owned capacity and makers’ yearly shipments are shown separately and never added: the same panel
							would otherwise count twice, once when it is made and once when it is owned.
						</p>
						<p class="meta">
							<strong>A fund.</strong> Funds are looked through by holding weight. {ex.maker.name} is {num(ex.fund.weight * 100, 2)}% of
							{ex.fund.ticker},<Ref n={[ex.fund.n]} /> so €1,000 in {ex.fund.ticker} counts as €{num(AMOUNT * ex.fund.weight, 2)} held in
							{ex.maker.name}. Coverage counts only holdings with a market value: a holding Leyden does not list, or one the
							market data provider has no market value for, adds no watts and shows as not looked through.
						</p>
						<p class="meta">
							<strong>The ranking</strong> compares watts of owned capacity per €1,000 of the whole portfolio entered, so the
							size of a portfolio does not show. The two holdings above, €2,000 in all, own {num(ownedW)} W: {num(ownedW / 2)} W per
							€1,000. <strong>The per-person benchmark</strong> also uses owned capacity: the {num(ex.perPerson.targetTw, 1)} TW
							target<Ref n={[ex.perPerson.targetN]} /> shared among {num(ex.perPerson.population / 1e9, 1)} billion people<Ref n={[ex.perPerson.populationN]} />
							is about {num((ex.perPerson.targetTw * 1e12) / ex.perPerson.population / 1000, 2)} kW each.
						</p>
						<p class="meta">
							<strong>Regions.</strong> The split by region weights each company by the figures its report gives by country.
							{ex.split.name} delivered {capacity(ex.split.usGw)} of its {capacity(ex.split.totalGw)} in the year to the United
							States,<Ref n={[ex.split.n]} /> so {num((ex.split.usGw / ex.split.totalGw) * 100)}% of a {ex.split.name} holding counts there. What a
							report does not assign to a country shows as “not split by country”.
						</p>
					</div>
				{/if}
				<p class="meta">
					The target mix on the portfolio page starts at neutral starting values. They are not a recommendation; set your
					own. Each company page says what its figures include, for example consolidated or pro rata, or a lower bound.
				</p>
			</div>
		</div>
	</section>
</div>

<style>
	section {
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
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 32px 48px;
		align-items: start;
		border-top: 3px solid var(--ink);
		padding-top: 24px;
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
	.methods {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.methods h2 {
		font-size: var(--t-lg);
	}
	.methods h3 {
		font-size: var(--t-lg);
		padding-top: 12px;
		scroll-margin-top: 24px;
	}
	.example {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding-left: 12px;
		border-left: 3px solid var(--hair);
	}
	@media (max-width: 800px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
