<script lang="ts" module>
	export interface HoldingRow {
		/** Stable per holding (the ticker; numbered for holdings outside the list), so focus follows the holding. */
		key: string;
		/** The ticker; OTHER for a holding outside the list. */
		ticker: string;
		name: string;
		badge: string;
		/** The badge on phones. */
		badgeShort: string;
		/** The badge is a projection label, styled as everywhere else; otherwise a muted state such as "No market data". */
		projection: boolean;
		share: string;
		/** What the holding adds in look-through, or why it adds nothing; empty when the badge already says. */
		watts: string;
		/** True when it adds nothing. */
		zero: boolean;
		amount: number;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import AddHoldingForm from '#lib/components/portfolio/AddHoldingForm.svelte';
	import ImportBox from '#lib/components/portfolio/ImportBox.svelte';
	import MockBanner from '#lib/components/MockBanner.svelte';
	import Ref from '#lib/components/Ref.svelte';
	import { decimalStyleOf, parseMoneyInput, type DecimalStyle } from '#lib/domain/brokercsv.ts';
	import { horizonDefinition } from '#lib/domain/horizon.ts';
	import { amountProblem, amountText, checkAmount } from '#lib/domain/holdings.ts';
	import type { Currency } from '#lib/domain/lookthrough.ts';
	import type { MarketInfo } from '#lib/market.ts';
	import { money } from '#lib/format.ts';
	import { MAX_AMOUNT } from '#lib/portfolio.ts';
	import type { PortfolioEdits } from '#lib/portfolio-edits.svelte.ts';

	interface Option {
		ticker: string;
		name: string;
	}
	interface Props {
		rows: HoldingRow[];
		currency: Currency;
		companies: Option[];
		funds: Option[];
		/** Every change to the list goes through it. */
		edits: PortfolioEdits;
		/** The market data provider gives 2030 projections. */
		with2030: boolean;
		/** The rate switching currency converts at, e.g. "1 € = $1.17", and its source number. */
		rate: { text: string; ref: number | undefined } | null;
		/** One line of results above the list, for phones, where the results come after it. */
		summary: string;
		/** Under the summary, a one-line note when its figures are mock data. */
		market: MarketInfo;
		/** Offer the demo portfolio. Signed out only: in an account it would be saved, and ranked if public. */
		demo: boolean;
	}
	let { rows, currency, companies, funds, edits, with2030, rate, summary, market, demo }: Props = $props();

	let rowMsg = $state<{ key: string; text: string } | null>(null);
	// Amounts in the fields follow the decimal style the user last typed ("2500,50" after "2.500,50").
	let style = $state<DecimalStyle>('us');
	let list: HTMLUListElement | undefined = $state();
	let form: AddHoldingForm | undefined = $state();
	let undoLine: HTMLParagraphElement | undefined = $state();
	// Row messages name amounts in the old currency; they no longer apply after a switch.
	let shownCurrency = untrack(() => currency);
	$effect(() => {
		if (currency === shownCurrency) return;
		shownCurrency = currency;
		untrack(() => (rowMsg = null));
	});

	const unitWord = $derived(currency === 'EUR' ? 'euros' : 'dollars');
	const cap = $derived(money(MAX_AMOUNT, currency, true));
	const undo = $derived(edits.undo);

	function edit(index: number, key: string, e: Event & { currentTarget: HTMLInputElement }) {
		const c = checkAmount(parseMoneyInput(e.currentTarget.value), true);
		if (!c.ok) {
			rowMsg = { key, text: amountProblem(c, currency) + ' The amount was not changed.' };
			e.currentTarget.value = amountText(rows[index].amount, style);
			return;
		}
		style = decimalStyleOf(e.currentTarget.value) ?? style;
		rowMsg = c.capped ? { key, text: `Amounts are capped at ${cap} per holding.` } : null;
		edits.setAmount(index, c.amount);
		// Show the amount as saved, also when the list itself did not change.
		e.currentTarget.value = amountText(c.amount, style);
	}

	async function remove(index: number) {
		// Focus goes to the next holding's remove button, else the previous one, else the add form.
		const next = rows[index + 1]?.key ?? rows[index - 1]?.key ?? null;
		rowMsg = null;
		edits.remove(index);
		await tick();
		const target = next ? list?.querySelector<HTMLElement>(`li[data-key="${CSS.escape(next)}"] .x`) : null;
		if (target) target.focus();
		else form?.focus();
	}

	// The empty box and its button go away, so focus moves to the list that replaces them.
	async function loadDemo() {
		edits.loadDemo();
		await tick();
		list?.focus();
	}

	// The list and its buttons go away, so focus moves to the line that offers Undo.
	async function removeAll() {
		rowMsg = null;
		edits.removeAll();
		await tick();
		undoLine?.focus();
	}

	// The Undo button goes away, so focus moves to the line that says what happened.
	async function restore() {
		edits.restore();
		await tick();
		undoLine?.focus();
	}
</script>

<div class="panel" data-testid="holdings">
	<div class="head">
		<h2 class="kicker">Holdings</h2>
		<div class="cur">
			<div class="seg" role="group" aria-label="Currency" aria-describedby="cur-note">
				{#each ['EUR', 'USD'] as const as c (c)}
					<button type="button" class="btn" aria-pressed={currency === c} onclick={() => edits.setCurrency(c)}>{c}</button>
				{/each}
			</div>
		</div>
	</div>
	<p class="fine cur-note" id="cur-note" data-testid="currency-note">
		{#if rate}Switching converts your amounts at the ECB reference <span class="nowrap">rate ({rate.text})<Ref n={[rate.ref]} />.</span>{:else}Switching converts your amounts.{/if}
	</p>

	<!-- Always in the page, so screen readers announce the text when it is set. -->
	<div class="status" role="status" data-testid="undo-status">
		{#if undo}<p class="meta" tabindex="-1" bind:this={undoLine}>
				{undo.text}
				{#if undo.canUndo}<button type="button" class="link" onclick={restore}>Undo</button>{/if}
			</p>{/if}
	</div>

	{#if rows.length === 0}
		<div class="empty hair" data-testid="empty">
			{#if demo}
				<p>No holdings yet. Add one below, import a broker file or try the demo portfolio.</p>
				<button type="button" class="btn" onclick={loadDemo}>Load demo portfolio</button>
			{:else}
				<p>No holdings yet. Add one below or import a broker file.</p>
			{/if}
		</div>
	{:else}
		{#if summary}
			<div class="summary">
				<p data-testid="holdings-summary">{summary}</p>
				<MockBanner {market} short />
			</div>
		{/if}
		<ul aria-label="Your holdings" tabindex="-1" bind:this={list}>
			{#each rows as h, i (h.key)}
				<li class="row" data-key={h.key}>
					<span class="who">
						<span class="serif name">{h.name}</span>
						{#if h.watts}<span class="watts" class:zero={h.zero} data-testid="holding-watts">{h.watts}</span>{/if}
						{#if h.share}<span class="fine share">{h.share}</span>{/if}
						<span class="fine badge" class:projection={h.projection} data-testid="holding-badge"><span class="label-long">{h.badge}</span><span class="label-short">{h.badgeShort}</span></span>
					</span>
					<input
						type="text"
						inputmode="decimal"
						autocomplete="off"
						value={amountText(h.amount, style)}
						aria-label="Amount in {unitWord} for {h.name}"
						aria-invalid={rowMsg?.key === h.key}
						aria-describedby={rowMsg?.key === h.key ? 'row-msg-' + i : undefined}
						onchange={(e) => edit(i, h.key, e)}
					/>
					<button type="button" class="x" aria-label="Remove {h.name}" onclick={() => remove(i)}>
						<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3 L13 13 M13 3 L3 13" /></svg>
					</button>
					{#if rowMsg?.key === h.key}<p class="meta warn rowmsg" id="row-msg-{i}" role="alert">{rowMsg.text}</p>{/if}
				</li>
			{/each}
		</ul>
		{#if rows.length > 1}
			<div class="remove-all">
				<button type="button" class="link" onclick={removeAll}>Remove all</button>
			</div>
		{/if}
		<p class="fine notes" data-testid="not-in-list-note">
			Only the companies and funds in Leyden's list are looked through. Anything else counts toward your total but adds 0 W.
		</p>
		<p class="fine notes" data-testid="horizon-definition">{horizonDefinition(with2030)}</p>
	{/if}

	<AddHoldingForm bind:this={form} {currency} {companies} {funds} held={rows.map((r) => r.ticker)} onadd={edits.add} edits={edits.edits} bind:style />
	<ImportBox {edits} {unitWord} hasRows={rows.length > 0} />
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
	}
	.head {
		display: flex;
		justify-content: space-between;
		/* Kicker at the top, level with the kickers of the neighbouring columns, not centred on the 44px toggle. */
		align-items: flex-start;
		gap: 8px;
	}
	.cur .btn {
		min-width: 52px;
	}
	.cur-note {
		text-align: right;
		padding: 4px 0 8px;
	}
	/* The source mark stays with the rate rather than wrapping alone onto a line. */
	.nowrap {
		white-space: nowrap;
	}
	.status p {
		padding-bottom: 8px;
	}
	.link {
		min-height: 44px;
		padding: 0 8px;
		border: 0;
		background: transparent;
		color: var(--navy);
		font: 600 var(--t-sm) / 1 var(--sans);
		text-decoration: underline;
		cursor: pointer;
	}
	.remove-all {
		display: flex;
		justify-content: flex-end;
		border-top: 1px solid var(--hair);
	}
	.remove-all .link {
		padding: 0;
	}
	.empty {
		padding: 16px 0;
		font-size: var(--t-sm);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 112px 44px;
		gap: 8px;
		align-items: center;
		padding: 8px 0;
		border-top: 1px solid var(--hair);
	}
	.who {
		min-width: 0;
	}
	.name {
		font-size: var(--t-md);
		font-weight: 600;
		display: block;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	/* What the holding adds comes first and carries the weight; the projection label is a footnote to it. */
	.watts {
		display: block;
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--ink);
	}
	.watts.zero {
		color: var(--muted);
	}
	.share,
	.badge {
		display: block;
	}
	.summary {
		display: none;
		padding: 0 0 8px;
	}
	.summary > p:first-child {
		font-size: var(--t-sm);
		font-weight: 600;
		padding-bottom: 8px;
	}
	.notes {
		padding: 8px 0 4px;
	}
	.row input {
		width: 100%;
		padding: 0 8px;
		font-weight: 600;
		border-color: var(--stone);
		text-align: right;
	}
	.x {
		min-height: 44px;
		min-width: 44px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
		cursor: pointer;
		color: var(--muted);
	}
	.x:hover {
		background: var(--hover);
		color: var(--ink);
	}
	.x path {
		stroke: currentColor;
		stroke-width: 1.5;
		fill: none;
	}
	.warn {
		color: var(--rust);
		padding-top: 8px;
	}
	.rowmsg {
		grid-column: 1 / -1;
		padding-top: 0;
	}
	/* Phones and narrow tablets: the results come after the list, so a summary line leads it. */
	@media (max-width: 760px) {
		.summary {
			display: block;
		}
	}
	@media (max-width: 480px) {
		.cur-note {
			text-align: left;
		}
	}
</style>
