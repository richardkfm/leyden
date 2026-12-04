<script lang="ts">
	import { page } from '$app/state';
	import Ref from '#lib/components/Ref.svelte';
	import { marketSourceNumber } from '#lib/data.ts';

	let { data } = $props();

	const marketN = $derived(marketSourceNumber(data.sources));
	const companiesN = $derived(data.sources.find((s) => s.id === 'leyden-companies')?.n);
	const y = $derived(data.builtYear);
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
			<ol class="list">
				{#each data.sources as s (s.id)}
					<li id="src-{s.n}" class:hit={hit(s.n)}>
						<span class="n">[{s.n}]</span>
						<div>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external source link -->
							<a href={s.url} rel="external">{s.publisher}, {s.title}</a>
							<p class="meta">
								{s.year}. {s.usedFor}.
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external licence link -->
								<a href={s.licenceUrl} rel="external">{s.licence}</a>.
							</p>
						</div>
					</li>
				{/each}
				<li id="src-{marketN}" class:hit={hit(marketN)} data-testid="src-market">
					<span class="n">[{marketN}]</span>
					<div>
						<p class="title">Market data: {data.marketInfo.provider}</p>
						<p class="meta">
							Prices, analyst ratings and targets and market values{data.marketInfo.projection2030 ? ', and 2030 projections' : ''}.
							{#if data.marketInfo.mock}These figures are generated so the pages can be tried out. They are not real and are labelled as mock wherever they appear.{/if}
							{#if data.marketInfo.capacityMock}Company capacity, pipeline, storage, plans and fund holdings are generated for now, not real, and labelled as mock wherever they appear.{/if}
						</p>
					</div>
				</li>
			</ol>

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
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--t-sm);
	}
	.list li {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr);
		gap: 8px;
		padding: 12px 0;
		border-top: 1px solid var(--hair);
		scroll-margin-top: 24px;
	}
	.list li:first-child {
		border-top: 0;
		padding-top: 0;
	}
	/* The entry a footnote link jumped to. */
	.list li.hit {
		background: var(--mark);
		box-shadow: -8px 0 0 var(--mark), 8px 0 0 var(--mark);
	}
	.n {
		color: var(--muted);
	}
	.list li > div > a,
	.title {
		font-weight: 600;
	}
	.methods {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.methods h2 {
		font-size: var(--t-lg);
	}
	@media (max-width: 800px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
