<!--
	Offers this browser's own (signed-out) portfolio to the account it differs from. It is never saved on its own:
	only when the user chooses to, with a confirmation before it replaces a saved one. Used on /portfolio (through
	AccountNotice) and on /account.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { AccountBackend, BrowserCopy } from '#lib/account-backend.ts';
	import { nHoldings } from '#lib/format.ts';
	import type { SyncError } from '#lib/portfolio-sync.ts';

	/** declinable: offer "Not now" and "Keep the account's"; off on /account, where the offer always shows. */
	let { backend, handle, declinable = true, level = 2 }: { backend: AccountBackend; handle?: string; declinable?: boolean; level?: 2 | 3 } =
		$props();

	let offer = $state<BrowserCopy | null>(null);
	let confirming = $state(false);
	let busy = $state(false);
	let result = $state('');
	let question = $state<HTMLElement>();
	let useButton = $state<HTMLButtonElement>();
	let resultLine = $state<HTMLElement>();
	onMount(() =>
		backend.offers((c) => {
			// A new offer: what was said about an earlier one (e.g. "now saved") no longer holds.
			if (c && !offer) result = '';
			offer = c;
			if (!c) confirming = false;
		})
	);

	const OUTCOME: Partial<Record<'saved' | SyncError, string>> = {
		conflict: 'Your saved portfolio changed meanwhile (another tab or device), so nothing was replaced. Check it and try again.',
		'signed-out': 'Your session ended, so nothing was saved. Sign in again.'
	};

	// Each step moves focus to what replaces the button just pressed, so keyboard and screen reader users stay in place.
	async function show(el: () => HTMLElement | undefined) {
		await tick();
		el()?.focus();
	}
	function ask(yes: boolean) {
		confirming = yes;
		void show(() => (yes ? question : useButton));
	}
	async function use() {
		busy = true;
		result = '';
		const outcome = await backend.useBrowserCopy();
		busy = false;
		confirming = false;
		result = outcome === 'saved' ? `This browser's portfolio is now saved in account ${handle}.` : (OUTCOME[outcome] ?? 'Could not save. Try again later.');
		void show(() => resultLine);
	}
	function decline() {
		backend.declineBrowserCopy();
		result = 'Nothing was saved to your account. This browser keeps its own portfolio; it is offered again only if it changes.';
		void show(() => resultLine);
	}
</script>

{#if offer}
	{@const n = offer.portfolio.holdings.length}
	<section class="note offer" aria-labelledby="offer-h" data-testid="browser-copy">
		<svelte:element this={`h${level}`} id="offer-h" class="kicker">This browser has its own portfolio</svelte:element>
		{#if offer.accountHoldings === null}
			<p>
				This browser has a portfolio with {nHoldings(n)} from before you signed in. Your account {handle} has none saved
				yet, and nothing is saved there unless you choose to.
			</p>
			<div class="row">
				<button class="btn dark" type="button" disabled={busy} onclick={use}>Save this browser's portfolio to account {handle}</button>
				{#if declinable}<button class="btn" type="button" disabled={busy} onclick={decline}>Not now</button>{/if}
			</div>
		{:else if confirming}
			<p bind:this={question} tabindex="-1">
				Replace the {nHoldings(offer.accountHoldings)} saved in account {handle} with this browser's {nHoldings(n)}? The account's
				current portfolio is not kept.
			</p>
			<div class="row">
				<button class="btn danger" type="button" disabled={busy} onclick={use}>Replace</button>
				<button class="btn" type="button" disabled={busy} onclick={() => ask(false)}>Cancel</button>
			</div>
		{:else}
			<p>
				This browser has a different portfolio ({nHoldings(n)}) from the one saved in your account {handle} ({nHoldings(
					offer.accountHoldings
				)}). Signed in, Leyden shows the account's.
			</p>
			<div class="row">
				<button bind:this={useButton} class="btn" type="button" onclick={() => ask(true)}>Use this browser's portfolio</button>
				{#if declinable}<button class="btn" type="button" onclick={decline}>Keep the account's</button>{/if}
			</div>
		{/if}
		<p class="meta">When you sign out, this browser shows its own copy again; changes made while signed in stay in your account.</p>
	</section>
{/if}
<!-- Always in the page, so screen readers announce the text when it arrives. -->
<p class="note status" role="status" tabindex="-1" bind:this={resultLine} data-testid="browser-copy-done">{result}</p>

<style>
	.note {
		max-width: 640px;
		font-size: var(--t-sm);
	}
	/* Out of the flow while empty, so it adds no gap. */
	.status:empty {
		position: absolute;
	}
	.offer {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px;
		border: 1px solid var(--ink);
		border-radius: var(--radius);
		background: #fff;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 12px;
	}
	.danger {
		color: var(--rust);
		border-color: var(--rust);
	}
</style>
