<script lang="ts">
	import { untrack } from 'svelte';
	import { decimalStyleOf, otherLabel, parseMoneyInput, type DecimalStyle } from '#lib/domain/brokercsv.ts';
	import { amountProblem, amountText, checkAmount } from '#lib/domain/holdings.ts';
	import { OTHER, type Currency } from '#lib/domain/lookthrough.ts';
	import { money, moneyEntered } from '#lib/format.ts';
	import { MAX_AMOUNT, MAX_LABEL } from '#lib/portfolio.ts';

	interface Option {
		ticker: string;
		name: string;
	}
	interface Props {
		currency: Currency;
		companies: Option[];
		funds: Option[];
		/** Tickers already in the list, so a second add can say it added to the holding. */
		held: string[];
		/** Adds the amount; `capped` is true when an existing holding reached the cap, `now` is the holding's new amount. */
		onadd: (ticker: string, amount: number, label?: string) => { capped: boolean; now: number };
		/** Counts changes to the list; the messages here are about the last add and are cleared by any later change. */
		edits: number;
		/** The decimal style amounts show in, the one the user last typed. */
		style: DecimalStyle;
	}
	let { currency, companies, funds, held, onadd, edits, style = $bindable() }: Props = $props();

	const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, 'en');
	const sortedCompanies = $derived([...companies].sort(byName));
	const sortedFunds = $derived([...funds].sort(byName));

	// Starts on "Choose…": preselecting a company could read as a suggestion.
	let addTicker = $state('');
	let addAmount = $state('1000');
	let addLabel = $state('');
	let addMsg = $state('');
	let addDone = $state('');
	let select: HTMLSelectElement | undefined = $state();
	// The change count the messages belong to: any other change (an edit, a removal, a currency switch) clears them.
	let msgAt = untrack(() => edits);
	$effect(() => {
		if (edits === msgAt) return;
		msgAt = edits;
		untrack(() => {
			addMsg = '';
			addDone = '';
		});
	});

	export function focus() {
		select?.focus();
	}

	const symbol = $derived(currency === 'EUR' ? '€' : '$');
	const cap = $derived(money(MAX_AMOUNT, currency, true));
	const nameOf = (ticker: string) => [...companies, ...funds].find((o) => o.ticker === ticker)?.name ?? ticker;

	function add(e: SubmitEvent) {
		e.preventDefault();
		addDone = '';
		if (!addTicker) {
			addMsg = 'Choose a stock or fund first. Nothing was added.';
			select?.focus();
			return;
		}
		const c = checkAmount(parseMoneyInput(addAmount));
		if (!c.ok) {
			addMsg = amountProblem(c, currency) + ' Nothing was added.';
			return;
		}
		style = decimalStyleOf(addAmount) ?? style;
		addAmount = amountText(c.amount, style);
		const label = addTicker === OTHER ? addLabel.trim().slice(0, MAX_LABEL) || undefined : undefined;
		const existed = addTicker !== OTHER && held.includes(addTicker);
		const r = onadd(addTicker, c.amount, label);
		msgAt = edits;
		const name = addTicker === OTHER ? otherLabel(label) : nameOf(addTicker);
		addMsg = r.capped
			? `Added to the holding you already had, which is now capped at ${cap}.`
			: c.capped
				? `Amounts are capped at ${cap} per holding, so ${cap} was added.`
				: '';
		addDone = existed ? `Added ${moneyEntered(c.amount, currency)} to ${name} (now ${moneyEntered(r.now, currency)}).` : `Added ${name}, ${moneyEntered(r.now, currency)}.`;
		addLabel = '';
	}
</script>

<form class="add rule" aria-label="Add a holding" onsubmit={add}>
	<label class="grow2">
		Add a stock or fund
		<select bind:value={addTicker} bind:this={select} aria-invalid={addMsg.startsWith('Choose')}>
			<option value="" disabled>Choose…</option>
			<optgroup label="Companies">
				{#each sortedCompanies as c (c.ticker)}<option value={c.ticker}>{c.name} ({c.ticker})</option>{/each}
			</optgroup>
			<optgroup label="Funds">
				{#each sortedFunds as c (c.ticker)}<option value={c.ticker}>{c.name} ({c.ticker})</option>{/each}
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
		<input type="text" inputmode="decimal" autocomplete="off" bind:value={addAmount} aria-invalid={!!addMsg && addMsg.endsWith('Nothing was added.') && !addMsg.startsWith('Choose')} aria-describedby={addMsg ? 'add-msg' : undefined} />
	</label>
	<button type="submit" class="btn dark">Add</button>
</form>
{#if addMsg}<p class="meta warn" id="add-msg" role="alert" data-testid="add-msg">{addMsg}</p>{/if}
<!-- Always in the page, so screen readers announce the text when it is set. -->
<p class="meta done" role="status" data-testid="add-done">{addDone}</p>

<style>
	.add {
		padding-top: 12px;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: flex-end;
	}
	label {
		font-size: var(--t-sm);
		font-weight: 600;
		min-width: 0;
	}
	input,
	select {
		width: 100%;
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
		padding-top: 8px;
	}
	.done:not(:empty) {
		padding-top: 8px;
	}
	/* Phones: the stock or fund select takes a row of its own so names are not cut off. */
	@media (max-width: 480px) {
		.grow2 {
			flex-basis: 100%;
		}
	}
</style>
