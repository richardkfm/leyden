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
	import { NOT_IN_LIST, otherLabel } from '#lib/domain/brokercsv.ts';
	import { HORIZON_LABELS, HORIZON_SHORT, horizon, type Horizon } from '#lib/domain/horizon.ts';
	import type { Area } from '#lib/domain/areas.ts';
	import { holdingLine, lookThrough, OTHER, perPersonW } from '#lib/domain/lookthrough.ts';
	import { compareMix, shownTargets, showsGaps, stepTarget, targetSum } from '#lib/domain/targetmix.ts';
	import { power, share } from '#lib/format.ts';
	import { own } from '#lib/own.ts';
	import { createPortfolioEdits } from '#lib/portfolio-edits.svelte.ts';
	import { createPortfolioStore, localBackend } from '#lib/portfolio-store.svelte.ts';
	import { accountBackend, type AccountStatus } from '#lib/account-backend.ts';
	import { resolve } from '$app/paths';

	let { data } = $props();

	// Signed in: the portfolio lives in the account. Signed out: only in this browser.
	let sync = $state<AccountStatus | null>(null);
	// Chosen once per page load; signing in or out reloads the page.
	const account = untrack(() => data.user) ? accountBackend({ onStatus: (s) => (sync = s), fallback: localBackend(), events: () => globalThis.document }) : null;
	const store = createPortfolioStore(account ?? localBackend());
	const edits = createPortfolioEdits(store, {
		companies: () => data.companies,
		perEur: () => data.fx.perEur,
		// Generated prices would put made-up amounts into the user's own list.
		price: (ticker) => {
			const s = data.market.mock ? undefined : own(data.snapshots, ticker);
			return s ? { value: s.price, currency: s.currency, asOf: s.asOf } : null;
		}
	});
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
	const lt = $derived(lookThrough(p.holdings, p.currency, byTicker, data.snapshots, perEur, { regionShares: data.regionShares, uncovered: data.uncovered, basis: data.basis, sourced: data.sourced }));
	const targets = $derived(shownTargets(p.targets));
	const mixRows = $derived(compareMix(lt.byArea, lt.transition, targets, lt.unclassified));
	const sum = $derived(targetSum(targets));
	// Sources of the regions shown: each held company's split by country, or a held fund's country weights or holdings.
	const regionRefs = $derived([...new Set(p.holdings.flatMap((h) => own(data.regionRefs, h.ticker) ?? []))].sort((a, b) => a - b));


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

	// The projection labels share one neutral style (`.projection`); the two states without a label stay muted.
	const BADGES: Record<Horizon | 'other' | 'nodata', [string, string, boolean]> = {
		quick: [HORIZON_LABELS.quick, HORIZON_SHORT.quick, true],
		long: [HORIZON_LABELS.long, HORIZON_SHORT.long, true],
		steady: [HORIZON_LABELS.steady, HORIZON_SHORT.steady, true],
		// In the list, but the market data provider has nothing for it: not the same as not being in the list.
		nodata: ["In Leyden's list, no market data", 'No market data', false],
		other: [...NOT_IN_LIST, false]
	};
	const rows: HoldingRow[] = $derived.by(() => {
		let others = 0;
		return p.holdings.map((h, i) => {
			const c = own(byTicker, h.ticker), s = own(data.snapshots, h.ticker);
			const look = lt.perHolding[i];
			// A fund without a price of its own still adds watts through its holdings, so it is not without data.
			const [badge, badgeShort, projection] = BADGES[!c ? 'other' : s ? horizon(s) : look.reason === null ? 'steady' : 'nodata'];
			return {
				key: h.ticker === OTHER ? `${OTHER}-${++others}` : h.ticker,
				ticker: h.ticker,
				name: c ? c.name : otherLabel(h.label),
				badge,
				badgeShort,
				projection,
				share: lt.total ? share(h.amount / lt.total) + ' of portfolio' : '',
				// The badge already says a holding outside the list adds 0 W.
				watts: c ? holdingLine(look, c.exchange) : '',
				zero: look.reason !== null,
				amount: h.amount
			};
		});
	});
	const summary = $derived(
		`${power(lt.ownedW)} owned · ${power(lt.shippedWPerYear)} shipped a year · ${lt.total ? share(lt.transition / lt.total) : '0%'} in the transition`
	);
	const rate = $derived(data.fx.perEur.USD ? { text: `1 € = $${data.fx.perEur.USD}`, ref: data.sources.fx?.n } : null);
	const companies = $derived(data.companies.filter((c) => c.group !== 'fund'));
	const funds = $derived(data.companies.filter((c) => c.group === 'fund'));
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
				<LookThroughPanel {lt} currency={p.currency} {benchmark} market={data.market} empty={rows.length === 0} demo={!account} />
			</div>
			<div class="col c2">
				<HoldingsEditor {rows} currency={p.currency} {companies} {funds} {edits} with2030={data.market.projection2030} {rate} {summary} market={data.market} demo={!account} />
				{#if data.user && sync}
					<p class={['meta', (sync.kind === 'error' || sync.kind === 'conflict') && 'warn']} role="status" data-testid="sync-status">
						{syncText(sync)} <a href={resolve('/account')}>Account</a>
					</p>
				{/if}
				{#if !store.saved}<p class="meta warn" role="alert">This browser would not save your portfolio; it will be gone when you leave.</p>{/if}
			</div>
			{#if rows.length}
				<div class="col c3">
					<HorizonSplit byHorizon={lt.byHorizon} total={lt.total} with2030={data.market.projection2030} />
				</div>
			{/if}
		</div>

		<div class="cols rule lower">
			<div class="col c4">
				<TargetMixPanel
					rows={mixRows}
					{sum}
					currency={p.currency}
					empty={lt.transition === 0}
					unclassified={lt.transition > 0 ? lt.unclassified / lt.transition : 0}
					own={p.targets !== null}
					gaps={showsGaps(p.targets)}
					onstep={(a: Area, d) => store.update((x) => ({ ...x, targets: stepTarget(x.targets, a, d) }))}
					onreset={() => store.update((x) => ({ ...x, targets: null }))}
				/>
			</div>
			<div class="col c5">
				<h2 class="serif">Where your money builds</h2>
				<p class="meta" data-testid="regions-method">
					Each company counts where its annual report puts its capacity: the same figure as the look-through (owned, shipped
					or storage), split by the countries the report names<Ref n={regionRefs} />. What a report does not assign to a
					country, and companies whose reports give no split, show as “Not split by country”. Funds use the issuer's country
					weights; a broad fund, or one without such weights, uses the splits of its listed companies.
				</p>
				{#if lt.transition > 0}
					<RegionBars regions={lt.regions} unsplit={lt.unsplit} />
				{:else}
					<p class="meta" data-testid="regions-empty">Shows once you hold listed companies or funds.</p>
				{/if}
				<p class="meta hair note">
					Amounts are converted to dollars with ECB reference rates<Ref n={[data.sources.fx?.n]} />
					for the stake calculation. Market values and analyst figures come from the market data
					provider<Ref n={[data.marketN]} />{#if data.market.mock}; here they are mock data{/if}. Company capacity comes from
					the companies' annual reports and fund holdings from the issuers' holdings files{#if data.market.capacityMock}; here they are mock data{:else}, each cited on its company page{/if}.
					This is informational, not a recommendation to buy or sell.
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
	/* Phones: the holdings come first, so the list (or the demo button) and the add form are on the first screen. */
	@media (max-width: 760px) {
		.c2 {
			order: -1;
		}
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
