<script lang="ts" module>
	export interface HoldingRow {
		/** Stable per holding (the ticker; numbered for holdings outside the list), so focus follows the holding. */
		key: string;
		name: string;
		badge: string;
		/** The badge on phones. */
		badgeShort: string;
		badgeCol: string;
		share: string;
		/** What the holding adds in look-through, or why it adds nothing; empty when the badge already says. */
		watts: string;
		/** True when it adds nothing. */
		zero: boolean;
		amount: number;
	}
	/** A broker file read while the list was not empty, waiting for the user to choose what to do with it. */
	export interface PendingImport {
		incoming: number;
		existing: number;
	}
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Ref from '#lib/components/Ref.svelte';
	import { parseMoneyInput } from '#lib/domain/brokercsv.ts';
	import { horizonDefinition } from '#lib/domain/horizon.ts';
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
		/** Adds the amount; `capped` is true when an existing holding reached the cap, `now` is the holding's new amount. */
		onadd: (ticker: string, amount: number, label?: string) => { capped: boolean; now: number };
		onamount: (index: number, amount: number) => void;
		onremove: (index: number) => void;
		oncurrency: (c: Currency) => void;
		onimport: (file: File) => void;
		/** The market data provider gives 2030 projections. */
		with2030: boolean;
		/** The rate switching currency converts at, e.g. "1 € = $1.17", and its source number. */
		rate: { text: string; ref: number | undefined } | null;
		/** The last removal or import, which Undo reverts. */
		undo: string | null;
		onundo: () => void;
		pending: PendingImport | null;
		onpending: (choice: 'replace' | 'add' | 'cancel') => void;
		/** One line of results under the list, for phones, where the results are further down. */
		summary: string;
	}
	let { rows, currency, companies, funds, importMsg, onadd, onamount, onremove, oncurrency, onimport, with2030, rate, undo, onundo, pending, onpending, summary }: Props = $props();

	const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, 'en');
	const sortedCompanies = $derived([...companies].sort(byName));
	const sortedFunds = $derived([...funds].sort(byName));

	// Starts on "Choose…": preselecting a company could read as a suggestion.
	let addTicker = $state('');
	let addAmount = $state('1000');
	let addLabel = $state('');
	let addMsg = $state('');
	let addDone = $state('');
	let rowMsg = $state<{ key: string; text: string } | null>(null);
	let select: HTMLSelectElement | undefined = $state();
	let list: HTMLUListElement | undefined = $state();
	let pendingBox: HTMLDivElement | undefined = $state();
	// These messages name amounts in the old currency; they no longer apply after a switch.
	let shownCurrency = untrack(() => currency);
	$effect(() => {
		if (currency === shownCurrency) return;
		shownCurrency = currency;
		untrack(() => {
			rowMsg = null;
			addMsg = '';
			addDone = '';
		});
	});
	// Move focus to the choice when a file waits for one, so keyboard and screen reader users meet it.
	$effect(() => {
		if (pending) void tick().then(() => pendingBox?.querySelector('button')?.focus());
	});

	const symbol = $derived(currency === 'EUR' ? '€' : '$');
	const unitWord = $derived(currency === 'EUR' ? 'euros' : 'dollars');
	const cap = $derived(formatMoney(MAX_AMOUNT, currency));
	const nameOf = (ticker: string) => [...companies, ...funds].find((o) => o.ticker === ticker)?.name ?? ticker;

	function problem(c: AmountCheck & { ok: false }): string {
		if (c.reason === 'invalid') return 'Enter the amount as a number, for example 1500, 12,5 or 1.234,56.';
		if (c.reason === 'negative') return 'Amounts cannot be negative.';
		return `The smallest amount is ${symbol}0.01.`;
	}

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
			addMsg = problem(c) + ' Nothing was added.';
			return;
		}
		addAmount = amountText(c.amount);
		const label = addTicker === OTHER ? addLabel.trim().slice(0, 60) || 'Other holding' : undefined;
		const r = onadd(addTicker, c.amount, label);
		const name = label ?? nameOf(addTicker);
		addMsg = r.capped
			? `Added to the holding you already had, which is now capped at ${cap}.`
			: c.capped
				? `Amounts are capped at ${cap} per holding, so ${cap} was added.`
				: '';
		addDone = r.now > c.amount + 0.005 ? `Added ${formatMoney(c.amount, currency)} to ${name} (now ${formatMoney(r.now, currency)}).` : `Added ${name}, ${formatMoney(r.now, currency)}.`;
		addLabel = '';
	}

	function edit(index: number, key: string, e: Event & { currentTarget: HTMLInputElement }) {
		const c = checkAmount(parseMoneyInput(e.currentTarget.value), true);
		if (!c.ok) {
			rowMsg = { key, text: problem(c) + ' The amount was not changed.' };
			e.currentTarget.value = amountText(rows[index].amount);
			return;
		}
		rowMsg = c.capped ? { key, text: `Amounts are capped at ${cap} per holding.` } : null;
		onamount(index, c.amount);
		// Show the amount as saved, also when the list itself did not change.
		e.currentTarget.value = amountText(c.amount);
	}

	async function remove(index: number) {
		// Focus goes to the next holding's remove button, else the previous one, else the add form.
		const next = rows[index + 1]?.key ?? rows[index - 1]?.key ?? null;
		rowMsg = null;
		onremove(index);
		await tick();
		const target = next ? list?.querySelector<HTMLElement>(`li[data-key="${CSS.escape(next)}"] .x`) : null;
		(target ?? select)?.focus();
	}

	function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const f = e.currentTarget.files?.[0];
		if (f) onimport(f);
		// Clear, so choosing the same file again imports it again.
		e.currentTarget.value = '';
	}
	const holdingsWord = (n: number) => (n === 1 ? '1 holding' : `${n} holdings`);
</script>

<div class="panel" data-testid="holdings">
	<div class="head">
		<h2 class="kicker">Holdings</h2>
		<div class="cur">
			<div class="seg" role="group" aria-label="Currency" aria-describedby="cur-note">
				{#each ['EUR', 'USD'] as const as c (c)}
					<button type="button" class="btn" aria-pressed={currency === c} onclick={() => oncurrency(c)}>{c}</button>
				{/each}
			</div>
		</div>
	</div>
	<p class="fine cur-note" id="cur-note" data-testid="currency-note">
		{#if rate}Switching converts your amounts at the ECB reference rate ({rate.text})<Ref n={[rate.ref]} />.{:else}Switching converts your amounts.{/if}
	</p>

	<div class="status" role="status" data-testid="undo-status">
		{#if undo}<p class="meta">{undo} <button type="button" class="link" onclick={onundo}>Undo</button></p>{/if}
	</div>

	{#if rows.length === 0}
		<p class="empty hair" data-testid="empty">No holdings yet. Add one below or import a broker file.</p>
	{:else}
		<ul aria-label="Your holdings" bind:this={list}>
			{#each rows as h, i (h.key)}
				<li class="row" data-key={h.key}>
					<span class="who">
						<span class="serif name">{h.name}</span>
						<span class="badge" style:color={h.badgeCol} data-testid="holding-badge"><span class="label-long">{h.badge}</span><span class="label-short">{h.badgeShort}</span></span>{#if h.share}<span class="fine share">{h.share}</span>{/if}
						{#if h.watts}<span class="fine watts" class:zero={h.zero} data-testid="holding-watts">{h.watts}</span>{/if}
					</span>
					<input
						type="text"
						inputmode="decimal"
						autocomplete="off"
						value={amountText(h.amount)}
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
		{#if summary}<p class="summary" data-testid="holdings-summary">{summary}</p>{/if}
		<p class="fine notes" data-testid="not-in-list-note">
			Only the companies and funds in Leyden's list are looked through. Anything else counts toward your total but adds 0 W.
		</p>
		<p class="fine notes" data-testid="horizon-definition">{horizonDefinition(with2030)}</p>
	{/if}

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
	<p class="meta done" role="status" data-testid="add-done">{addDone}</p>

	<div class="import">
		<p class="import-help" id="import-help">
			Import a broker CSV (ticker or name, amount in {unitWord}; amounts marked in another currency are converted). {#if rows.length}You
				can replace your list or add to it.{/if}
		</p>
		{#if pending}
			<div class="pending" role="group" aria-label="Import choice" bind:this={pendingBox} data-testid="import-choice">
				<p>Replace your {holdingsWord(pending.existing)} with the {holdingsWord(pending.incoming)} in this file, or add them to your list?</p>
				<div class="choices">
					<button type="button" class="btn dark" onclick={() => onpending('replace')}>Replace</button>
					<button type="button" class="btn" onclick={() => onpending('add')}>Add to them</button>
					<button type="button" class="btn" onclick={() => onpending('cancel')}>Cancel</button>
				</div>
			</div>
		{:else}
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
		{/if}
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
	}
	.cur .btn {
		min-width: 52px;
	}
	.cur-note {
		text-align: right;
		padding: 4px 0 8px;
	}
	.status:empty {
		display: none;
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
	.empty {
		padding: 16px 0;
		font-size: var(--t-sm);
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
	.badge {
		font-size: var(--t-xs);
		font-weight: 600;
	}
	.watts {
		display: block;
		color: var(--ink);
	}
	.watts.zero {
		color: var(--muted);
	}
	.summary {
		display: none;
		padding: 8px 0 0;
		border-top: 1px solid var(--hair);
		font-size: var(--t-sm);
		font-weight: 600;
	}
	.notes {
		padding: 8px 0 4px;
	}
	input,
	select {
		width: 100%;
	}
	.row input {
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
	.done:empty {
		display: none;
	}
	.done {
		padding-top: 8px;
	}
	.rowmsg {
		grid-column: 1 / -1;
		padding-top: 0;
	}
	.import {
		padding-top: 16px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}
	.import-help {
		font-size: var(--t-sm);
	}
	.pending {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: var(--t-sm);
		background: var(--mark);
		padding: 8px 12px;
		align-self: stretch;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	/* Undo the field styles, which outrank .visually-hidden. */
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
	.share {
		display: block;
	}
	/* Phones and narrow tablets: the results sit below the list, so a summary line follows it. */
	@media (max-width: 760px) {
		.summary {
			display: block;
		}
	}
	/* Phones: the stock or fund select takes a row of its own so names are not cut off. */
	@media (max-width: 480px) {
		.grow2 {
			flex-basis: 100%;
		}
		.cur-note {
			text-align: left;
		}
	}
</style>
