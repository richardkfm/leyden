<script lang="ts" module>
	export interface HoldingRow {
		name: string;
		badge: string;
		/** The badge on phones. */
		badgeShort: string;
		badgeCol: string;
		share: string;
		amount: number;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { parseMoneyInput } from '#lib/domain/brokercsv.ts';
	import { HORIZON_DEFINITION } from '#lib/domain/companies.ts';
	import { amountText, checkAmount, type AmountCheck } from '#lib/domain/holdings.ts';
	import { OTHER, type Currency } from '#lib/domain/lookthrough.ts';
	import { formatMoney } from '#lib/domain/units.ts';
	import { MAX_AMOUNT } from '#lib/portfolio.ts';

	interface Option {
		ticker: string;
		name: string;
	}
	interface Props {
		rows: HoldingRow[];
		currency: Currency;
		companies: Option[];
		funds: Option[];
		importMsg: string;
		/** Returns true when the amount was added to an existing holding and the sum was capped. */
		onadd: (ticker: string, amount: number, label?: string) => boolean;
		onamount: (index: number, amount: number) => void;
		onremove: (index: number) => void;
		oncurrency: (c: Currency) => void;
		ondemo: () => void;
		onimport: (file: File) => void;
	}
	let { rows, currency, companies, funds, importMsg, onadd, onamount, onremove, oncurrency, ondemo, onimport }: Props = $props();

	let addTicker = $state(untrack(() => companies[0]?.ticker ?? OTHER));
	let addAmount = $state('1000');
	let addLabel = $state('');
	let addMsg = $state('');
	let rowMsg = $state<{ index: number; text: string } | null>(null);
	// These messages name amounts in the old currency; they no longer apply after a switch.
	let shownCurrency = untrack(() => currency);
	$effect(() => {
		if (currency === shownCurrency) return;
		shownCurrency = currency;
		untrack(() => {
			rowMsg = null;
			addMsg = '';
		});
	});

	const symbol = $derived(currency === 'EUR' ? '€' : '$');
	const unitWord = $derived(currency === 'EUR' ? 'euros' : 'dollars');
	const cap = $derived(formatMoney(MAX_AMOUNT, currency));

	function problem(c: AmountCheck & { ok: false }): string {
		if (c.reason === 'invalid') return 'Enter the amount as a number, for example 1500, 12,5 or 1.234,56.';
		if (c.reason === 'negative') return 'Amounts cannot be negative.';
		return `The smallest amount is ${symbol}0.01.`;
	}

	function add() {
		const c = checkAmount(parseMoneyInput(addAmount));
		if (!c.ok) {
			addMsg = problem(c) + ' Nothing was added.';
			return;
		}
		addAmount = amountText(c.amount);
		const label = addTicker === OTHER ? addLabel.trim().slice(0, 60) || 'Other holding' : undefined;
		// True when the holding already existed and the sum reached the cap: then less than the amount was added.
		const totalCapped = onadd(addTicker, c.amount, label);
		addMsg = totalCapped
			? `Added to the holding you already had, which is now capped at ${cap}.`
			: c.capped
				? `Amounts are capped at ${cap} per holding, so ${cap} was added.`
				: '';
		addLabel = '';
	}

	function edit(index: number, e: Event & { currentTarget: HTMLInputElement }) {
		const c = checkAmount(parseMoneyInput(e.currentTarget.value), true);
		if (!c.ok) {
			rowMsg = { index, text: problem(c) + ' The amount was not changed.' };
			e.currentTarget.value = amountText(rows[index].amount);
			return;
		}
		rowMsg = c.capped ? { index, text: `Amounts are capped at ${cap} per holding.` } : null;
		onamount(index, c.amount);
		// Show the amount as saved, also when the list itself did not change.
		e.currentTarget.value = amountText(c.amount);
	}

	function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const f = e.currentTarget.files?.[0];
		if (f) onimport(f);
		// Clear, so choosing the same file again imports it again.
		e.currentTarget.value = '';
	}
</script>

<div class="panel" data-testid="holdings">
	<div class="head">
		<h2 class="kicker">Holdings</h2>
		<div class="cur" role="group" aria-label="Currency">
			{#each ['EUR', 'USD'] as const as c (c)}
				<button type="button" class="btn" aria-pressed={currency === c} onclick={() => oncurrency(c)}>{c}</button>
			{/each}
		</div>
	</div>

	{#if rows.length === 0}
		<div class="empty hair" data-testid="empty">
			<p>No holdings yet. Add one below, import a broker file, or start with a made-up demo portfolio.</p>
			<button type="button" class="btn dark" onclick={ondemo}>Load demo portfolio</button>
		</div>
	{:else}
		<ul aria-label="Your holdings">
			{#each rows as h, i (i)}
				<li class="row">
					<span class="who">
						<span class="serif name">{h.name}</span>
						<span class="badge" style:color={h.badgeCol}><span class="label-long">{h.badge}</span><span class="label-short">{h.badgeShort}</span></span><span class="meta small nowrap">{h.share ? ` · ${h.share}` : ''}</span>
					</span>
					<input
						type="text"
						inputmode="decimal"
						autocomplete="off"
						value={amountText(h.amount)}
						aria-label="Amount in {unitWord} for {h.name}"
						aria-invalid={rowMsg?.index === i}
						aria-describedby={rowMsg?.index === i ? 'row-msg-' + i : undefined}
						onchange={(e) => edit(i, e)}
					/>
					<button type="button" class="x" aria-label="Remove {h.name}" onclick={() => ((rowMsg = null), onremove(i))}>
						<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3 L13 13 M13 3 L3 13" /></svg>
					</button>
					{#if rowMsg?.index === i}<p class="meta warn rowmsg" id="row-msg-{i}" role="alert">{rowMsg.text}</p>{/if}
				</li>
			{/each}
		</ul>
		<p class="meta small notes" data-testid="not-in-list-note">
			Only the companies and funds in Leyden's list are looked through. Anything else counts toward your total but adds 0 W.
		</p>
		<p class="meta small notes" data-testid="horizon-definition">{HORIZON_DEFINITION}</p>
	{/if}

	<div class="add rule" role="group" aria-label="Add a holding">
		<label class="grow2">
			Add a stock or fund
			<select bind:value={addTicker}>
				<optgroup label="Companies">
					{#each companies as c (c.ticker)}<option value={c.ticker}>{c.name} ({c.ticker})</option>{/each}
				</optgroup>
				<optgroup label="Funds">
					{#each funds as c (c.ticker)}<option value={c.ticker}>{c.name} ({c.ticker})</option>{/each}
				</optgroup>
				<option value={OTHER}>Other holding, counted as 0 W</option>
			</select>
		</label>
		{#if addTicker === OTHER}
			<label class="grow2">
				Name (optional)
				<input type="text" maxlength="60" bind:value={addLabel} placeholder="e.g. World equity ETF" autocomplete="off" />
			</label>
		{/if}
		<label class="grow1">
			Amount, {symbol}
			<input type="text" inputmode="decimal" autocomplete="off" bind:value={addAmount} aria-invalid={!!addMsg && addMsg.endsWith('Nothing was added.')} aria-describedby={addMsg ? 'add-msg' : undefined} />
		</label>
		<button type="button" class="btn dark" onclick={add}>Add</button>
	</div>
	{#if addMsg}<p class="meta warn" id="add-msg" role="alert" data-testid="add-msg">{addMsg}</p>{/if}

	<div class="import">
		<p class="import-help" id="import-help">Import a broker CSV (ticker or name, amount in {unitWord}; amounts marked in another currency are converted). Replaces the list above.</p>
		<!-- The native input is hidden but still focusable; the label is the visible 44px button. -->
		<label class="btn file">
			Choose a CSV file
			<input
				type="file"
				class="visually-hidden"
				aria-label="Import a broker CSV file"
				aria-describedby="import-help"
				accept=".csv,.txt,text/csv,text/plain,text/tab-separated-values"
				onchange={pick}
			/>
		</label>
		<p class="meta" role="status" data-testid="import-msg">{importMsg}</p>
	</div>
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
		padding-bottom: 6px;
	}
	.cur {
		display: flex;
	}
	.cur .btn {
		background: #fff;
		color: var(--ink);
		padding: 0 12px;
		min-width: 52px;
		border-radius: 0;
	}
	.cur .btn:first-child {
		border-radius: 3px 0 0 3px;
	}
	.cur .btn:last-child {
		border-radius: 0 3px 3px 0;
		border-left: 0;
	}
	.cur .btn[aria-pressed='true'] {
		background: var(--ink);
		color: #fff;
	}
	.btn.dark {
		background: var(--ink);
		color: #fff;
	}
	.empty {
		padding: 14px 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 10px;
		font-size: 14px;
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
		padding: 6px 0;
		border-top: 1px solid var(--hair);
	}
	.who {
		min-width: 0;
	}
	.name {
		font-size: 16px;
		font-weight: 600;
		display: block;
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.badge {
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
	}
	.notes {
		padding: 8px 0 4px;
	}
	.small {
		font-size: 12px;
	}
	input,
	select {
		font: 14px var(--sans);
		width: 100%;
		min-height: 44px;
		border: 1px solid var(--ink);
		border-radius: 3px;
		background: #fff;
		padding: 0 8px;
		color: var(--ink);
	}
	.row input {
		font-weight: 600;
		border-color: #c9c5bb;
		text-align: right;
	}
	.x {
		min-height: 44px;
		min-width: 44px;
		border: 0;
		background: transparent;
		cursor: pointer;
		color: var(--muted);
	}
	.x path {
		stroke: currentColor;
		stroke-width: 1.6;
		fill: none;
	}
	.add {
		padding-top: 10px;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: flex-end;
	}
	label {
		font-size: 12px;
		font-weight: 600;
		min-width: 0;
	}
	label > input,
	label > select {
		display: block;
		margin-top: 4px;
	}
	.grow2 {
		flex: 2 1 180px;
	}
	.grow1 {
		flex: 1 1 100px;
	}
	.warn {
		color: var(--rust);
		padding-top: 6px;
	}
	.rowmsg {
		grid-column: 1 / -1;
		padding-top: 0;
	}
	.import {
		padding-top: 12px;
	}
	.import-help {
		font-size: 12px;
		font-weight: 600;
		padding-bottom: 6px;
	}
	.btn.file {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 14px;
		background: #fff;
		color: var(--ink);
		font-size: 13px;
		font-weight: 600;
	}
	/* Undo the field styles above, which outrank .visually-hidden. */
	.btn.file {
		position: relative;
	}
	.btn.file input {
		width: 1px;
		min-height: 0;
		height: 1px;
		padding: 0;
		border: 0;
		margin: 0;
	}
	.btn.file:focus-within {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	@media (max-width: 640px) {
		/* 16px stops phones from zooming into a focused field. */
		input,
		select {
			font-size: 16px;
		}
	}
	.nowrap {
		white-space: nowrap;
	}
</style>
