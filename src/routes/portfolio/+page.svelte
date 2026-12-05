<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import AccountNotice from '#lib/components/AccountNotice.svelte';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
	import HoldingsEditor, { type HoldingRow } from '#lib/components/portfolio/HoldingsEditor.svelte';
	import HorizonSplit from '#lib/components/portfolio/HorizonSplit.svelte';
	import LookThroughPanel from '#lib/components/portfolio/LookThroughPanel.svelte';
	import RegionBars from '#lib/components/portfolio/RegionBars.svelte';
	import Ref from '#lib/components/Ref.svelte';
	import TargetMixPanel from '#lib/components/portfolio/TargetMixPanel.svelte';
	import { DEMO_CURRENCY, DEMO_HOLDINGS } from '#lib/demo.ts';
	import { decodeFile, importSummary, NOT_IN_LIST, otherLabel, parseBrokerCsv } from '#lib/domain/brokercsv.ts';
	import { addHolding, convertHoldings, removeHolding, setAmount } from '#lib/domain/holdings.ts';
	import { horizon, lookThrough, perPersonW, type Area, type Currency, type Horizon } from '#lib/domain/lookthrough.ts';
	import { compareMix, stepTarget, targetSum } from '#lib/domain/targetmix.ts';
	import { HORIZON_LABELS, HORIZON_SHORT } from '#lib/domain/companies.ts';
	import { formatMoney, formatShare } from '#lib/domain/units.ts';
	import { MAX_AMOUNT } from '#lib/portfolio.ts';
	import { own } from '#lib/own.ts';
	import { createPortfolioStore, localBackend } from '#lib/portfolio-store.svelte.ts';
	import { accountBackend, type AccountStatus } from '#lib/account-backend.ts';
	import { resolve } from '$app/paths';

	let { data } = $props();

	// Signed in: the portfolio lives in the account. Signed out: only in this browser.
	let sync = $state<AccountStatus | null>(null);
	// Chosen once per page load; signing in or out reloads the page.
	const account = untrack(() => data.user) ? accountBackend({ onStatus: (s) => (sync = s), fallback: localBackend(), events: () => globalThis.document }) : null;
	const store = createPortfolioStore(account ?? localBackend());
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
		store.load();
		const leave = () => void account?.flush();
		addEventListener('pagehide', leave);
		return () => {
			removeEventListener('pagehide', leave);
			leave();
			store.destroy();
		};
	});

	const SYNC_TEXT: Record<AccountStatus['kind'], string> = {
		account: 'Changes are saved to your account.',
		saving: 'Saving to your account…',
		saved: 'Saved to your account.',
		conflict: 'Your portfolio was changed on another tab or device. Your last change was not saved; this is the newer version.',
		error: 'Could not reach your account; your latest change is not saved yet. It is sent with your next change once the account can be reached.'
	};
	const syncText = (s: AccountStatus) =>
		s.kind !== 'error'
			? SYNC_TEXT[s.kind]
			: s.error === 'signed-out'
				? 'You are signed out; changes are not saved. Sign in again on the Account page.'
				: s.error === 'unreadable'
					? 'The portfolio saved in your account could not be read, so nothing is shown or saved. See the Account page.'
					: SYNC_TEXT.error;

	const p = $derived(store.portfolio);
	const perEur = $derived(data.fx.perEur);
	const byTicker = $derived(Object.fromEntries(data.companies.map((c) => [c.ticker, c])));
	const lt = $derived(lookThrough(p.holdings, p.currency, byTicker, data.snapshots, perEur));
	const mixRows = $derived(compareMix(lt.byArea, lt.transition, p.targets));
	const sum = $derived(targetSum(p.targets));


	const benchmark = $derived(
		data.population
			? {
					w: perPersonW(data.target.value, data.population.value),
					targetTw: data.target.value,
					targetYear: data.target.year,
					population: data.population.value,
					targetRef: data.sources.target?.n,
					populationRef: data.sources.population?.n
				}
			: null
	);

	// Neutral text colours: the labels describe projections and must not read as signals.
	const BADGES: Record<Horizon | 'other', [string, string, string]> = {
		quick: [HORIZON_LABELS.quick, HORIZON_SHORT.quick, '#12324F'],
		long: [HORIZON_LABELS.long, HORIZON_SHORT.long, '#12324F'],
		steady: [HORIZON_LABELS.steady, HORIZON_SHORT.steady, '#5A5A5A'],
		other: [...NOT_IN_LIST, '#5A5A5A']
	};
	const rows: HoldingRow[] = $derived(
		p.holdings.map((h) => {
			const c = own(byTicker, h.ticker), s = own(data.snapshots, h.ticker);
			const [badge, badgeShort, badgeCol] = BADGES[c && s ? horizon(s) : 'other'];
			return {
				name: c ? c.name : otherLabel(h.label),
				badge,
				badgeShort,
				badgeCol,
				share: lt.total ? formatShare(h.amount / lt.total) + ' of portfolio' : '',
				amount: h.amount
			};
		})
	);
	const companies = $derived(data.companies.filter((c) => c.group !== 'fund'));
	const funds = $derived(data.companies.filter((c) => c.group === 'fund'));

	let importMsg = $state('Example line: VWS;1500 or "Vestas Wind Systems",1500');
	const MAX_FILE_BYTES = 1_000_000;

	async function importFile(file: File) {
		if (file.size > MAX_FILE_BYTES) {
			importMsg = 'That file is larger than 1 MB. Export only your holdings and try again.';
			return;
		}
		// Read and parsed here in the browser; the file is never uploaded.
		const r = parseBrokerCsv(decodeFile(new Uint8Array(await file.arrayBuffer())), data.companies, { currency: p.currency, perEur });
		if (r.holdings.length) store.update((x) => ({ ...x, holdings: r.holdings }));
		importMsg = importSummary(r, formatMoney(MAX_AMOUNT, p.currency));
	}

	function add(ticker: string, amount: number, label?: string): boolean {
		let capped = false;
		store.update((x) => {
			const r = addHolding(x.holdings, label ? { ticker, amount, label } : { ticker, amount });
			capped = r.capped;
			return { ...x, holdings: r.list };
		});
		return capped;
	}

	function setCurrency(c: Currency) {
		if (c === p.currency) return;
		store.update((x) => ({ ...x, currency: c, holdings: convertHoldings(x.holdings, x.currency, c, perEur) }));
	}

	function loadDemo() {
		store.update((x) => ({ ...x, holdings: convertHoldings([...DEMO_HOLDINGS], DEMO_CURRENCY, x.currency, perEur) }));
		importMsg = 'Demo portfolio loaded. It is made up; replace it with your own holdings.';
	}
</script>

<svelte:head>
	<title>Your portfolio · Leyden</title>
</svelte:head>

<div class="page">
	<section class="intro" aria-labelledby="pf-title">
		<div class="intro-text">
			<p class="kicker">Your portfolio</p>
			<h1 id="pf-title" class="serif page-title">How much of the power shift do you own?</h1>
			<p class="lede sub">
				Enter your holdings or import a broker file.
				{#if data.user}Signed in, your portfolio is saved to your account, readable only by you.{:else}Everything stays in this
					browser: nothing you enter is sent to Leyden's server.{/if}
			</p>
		</div>
	</section>
	<Disclaimer />
	<AccountNotice backend={account} handle={data.user?.handle} unreachable={data.accountUnreachable} />

	<noscript><p class="no-js">The portfolio runs in your browser and needs JavaScript. <a href={resolve('/sources')}>Sources and methods</a> work without it.</p></noscript>

	{#if store.ready}
		{#if store.notice}<p class="meta warn" role="alert" data-testid="store-notice">{store.notice}</p>{/if}
		<div class="cols">
			<div class="col c1">
				<LookThroughPanel {lt} currency={p.currency} {benchmark} market={data.market} />
			</div>
			<div class="col c2">
				<HoldingsEditor
					{rows}
					currency={p.currency}
					{companies}
					{funds}
					{importMsg}
					onadd={add}
					onamount={(i, amount) => store.update((x) => ({ ...x, holdings: setAmount(x.holdings, i, amount) }))}
					onremove={(i) => store.update((x) => ({ ...x, holdings: removeHolding(x.holdings, i) }))}
					oncurrency={setCurrency}
					ondemo={loadDemo}
					onimport={importFile}
					with2030={data.market.projection2030}
				/>
				{#if data.user && sync}
					<p class={['meta', (sync.kind === 'error' || sync.kind === 'conflict') && 'warn']} role="status" data-testid="sync-status">
						{syncText(sync)} <a href={resolve('/account')}>Account</a>
					</p>
				{/if}
				{#if !store.saved}<p class="meta warn" role="alert">This browser would not save your portfolio; it will be gone when you leave.</p>{/if}
			</div>
			<div class="col c3">
				<HorizonSplit byHorizon={lt.byHorizon} total={lt.total} with2030={data.market.projection2030} />
			</div>
		</div>

		<div class="cols rule lower">
			<div class="col c4">
				<TargetMixPanel rows={mixRows} {sum} currency={p.currency} empty={lt.transition === 0} onstep={(a: Area, d) => store.update((x) => ({ ...x, targets: stepTarget(x.targets, a, d) }))} />
			</div>
			<div class="col c5">
				<h2 class="serif">Where your money builds</h2>
				<p class="meta">
					Look-through by the countries each company and fund is active in.<Ref n={[data.sources.companies?.n]} />
				</p>
				{#if lt.transition > 0}
					<RegionBars regions={lt.regions} />
				{:else}
					<p class="meta" data-testid="regions-empty">Shows once you hold listed companies or funds.</p>
				{/if}
				<p class="meta hair note">
					Amounts are converted to dollars with ECB reference rates<Ref n={[data.sources.fx?.n]} />
					for the stake calculation. Market values and analyst figures come from the market data
					provider<Ref n={[data.marketN]} />{#if data.market.mock}; here they are mock data{/if}. Company capacity comes from
					the companies' annual reports and fund holdings from the issuers' holdings files{#if data.market.capacityMock}; here they are mock data{:else}, each cited on its company page{/if}.
					This is a calculator for your own targets, not a recommendation to buy or sell.
				</p>
			</div>
		</div>
	{:else}
		<!-- Only once the page runs: without JavaScript the noscript note above says why nothing loads. -->
		{#if mounted}<p class="meta loading">Loading your portfolio from {data.user ? 'your account' : 'this browser'}…</p>{/if}
	{/if}

</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	/* As on the home page: no rule under the navigation, a 3px rule above each later section. */
	.intro {
		padding-top: 24px;
		display: flex;
		flex-wrap: wrap;
		gap: 12px 24px;
		align-items: flex-end;
	}
	.intro-text {
		flex: 999 1 420px;
		min-width: 0;
	}
	.sub {
		padding-top: 8px;
	}
	.cols {
		display: flex;
		flex-wrap: wrap;
		gap: 32px 40px;
	}
	.col {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.c1 {
		flex: 1 1 300px;
	}
	.c2 {
		flex: 1.3 1 380px;
	}
	.c3 {
		flex: 1 1 280px;
	}
	.c4 {
		flex: 2 1 520px;
	}
	.c5 {
		flex: 1 1 280px;
	}
	.lower {
		border-top-width: 3px;
		padding-top: 24px;
	}
	.note {
		padding-top: 12px;
	}
	.warn {
		color: var(--rust);
	}
	@media (max-width: 480px) {
		.c1,
		.c2,
		.c3,
		.c4,
		.c5 {
			flex-basis: 100%;
		}
	}
</style>
