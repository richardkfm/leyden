<!--
	What the portfolio page says about the account: a browser copy that is not in the account (the user chooses
	whether to use it; it is never saved on its own), an account that cannot be reached, and a sign-out just done.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { AccountBackend, BrowserCopy } from '#lib/account-backend.ts';

	let { backend, handle, unreachable = false }: { backend: AccountBackend | null; handle?: string; unreachable?: boolean } = $props();

	let offer = $state<BrowserCopy | null>(null);
	let confirming = $state(false);
	let busy = $state(false);
	let done = $state('');
	onMount(() =>
		backend?.offers((c) => {
			offer = c;
			if (!c) confirming = false;
		})
	);

	const count = (n: number) => `${n} ${n === 1 ? 'holding' : 'holdings'}`;

	async function use() {
		busy = true;
		const ok = (await backend?.useBrowserCopy()) ?? false;
		busy = false;
		confirming = false;
		done = ok ? `This browser's portfolio is now saved in account ${handle}.` : '';
	}
</script>

{#if unreachable}
	<p class="note warn" role="status" data-testid="account-unreachable">
		Your account can't be reached right now, so this page works as if you were signed out. Changes you make here stay
		in this browser only; they are not in your account.
	</p>
{:else if page.url.searchParams.has('signedout') && !backend}
	<p class="note" role="status" data-testid="signed-out-note">
		Signed out. This browser shows its own portfolio again, the one it had before you signed in. What you changed while
		signed in is kept in your account.
	</p>
{/if}

{#if offer}
	{@const n = offer.portfolio.holdings.length}
	<section class="note offer" aria-labelledby="offer-h" data-testid="browser-copy">
		<h2 id="offer-h" class="kicker">This browser has its own portfolio</h2>
		{#if offer.accountHoldings === null}
			<p>
				This browser has a portfolio with {count(n)} from before you signed in. Your account {handle} has none saved
				yet, and nothing is saved there unless you choose to.
			</p>
			<div class="row">
				<button class="btn dark" type="button" disabled={busy} onclick={use}>Save this browser's portfolio to account {handle}</button>
				<button class="btn" type="button" disabled={busy} onclick={() => backend?.declineBrowserCopy()}>Not now</button>
			</div>
		{:else if confirming}
			<p>
				Replace the {count(offer.accountHoldings)} saved in account {handle} with this browser's {count(n)}? The account's
				current portfolio is not kept.
			</p>
			<div class="row">
				<button class="btn dark" type="button" disabled={busy} onclick={use}>Replace</button>
				<button class="btn" type="button" disabled={busy} onclick={() => (confirming = false)}>Cancel</button>
			</div>
		{:else}
			<p>
				This browser has a different portfolio ({count(n)}) from the one saved in your account {handle} ({count(
					offer.accountHoldings
				)}). The account's is shown.
			</p>
			<div class="row">
				<button class="btn" type="button" onclick={() => (confirming = true)}>Use this browser's portfolio</button>
				<button class="btn" type="button" onclick={() => backend?.declineBrowserCopy()}>Keep the account's</button>
			</div>
		{/if}
		<p class="meta">When you sign out, this browser shows its own copy again; changes made while signed in stay in your account.</p>
	</section>
{/if}
{#if done}<p class="note" role="status" data-testid="browser-copy-done">{done}</p>{/if}

<style>
	.note {
		max-width: 640px;
		font-size: var(--t-sm);
	}
	.warn {
		color: var(--rust);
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
</style>
