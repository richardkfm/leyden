<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import SignInForm from '#lib/components/SignInForm.svelte';
	import { browserCopyToOffer, type BrowserCopy } from '#lib/account-backend.ts';
	import { HANDLE_PATTERN, isRandomHandle } from '#lib/handle.ts';
	import { localBackend } from '#lib/portfolio-store.svelte.ts';
	import { loadFromAccount, saveToAccount } from '#lib/portfolio-sync.ts';

	let { data, form } = $props();

	let hydrated = $state(false);
	let syncNote = $state('');
	onMount(() => {
		hydrated = true;
	});

	// This browser's own portfolio, offered when it differs from the account's. Read as /portfolio reads it.
	let offer = $state<BrowserCopy | null>(null);
	let confirming = $state(false);
	// The account version the offer was compared with: a save replaces only that one.
	let base: string | null = null;
	const savedAt = $derived(data.account?.saved?.updatedAt ?? null);
	$effect(() => {
		if (data.account && !data.account.unreadable) void readBrowserCopy(savedAt);
	});

	/** savedAt: the saved portfolio's version as the page shows it, null if none is saved. */
	async function readBrowserCopy(savedAt: string | null) {
		const local = (await localBackend().load()).portfolio;
		offer = null;
		if (!local?.holdings.length) return;
		// Only a saved portfolio has to be fetched, to tell whether the browser's differs from it.
		const r = savedAt === null ? null : await loadFromAccount();
		if (r && !r.ok) return;
		base = r?.value?.updatedAt ?? null;
		// Offered here even if declined on /portfolio: this is where the saved portfolio is managed.
		offer = browserCopyToOffer(local, r?.value?.portfolio ?? null, null);
	}

	async function saveLocal(c: BrowserCopy) {
		syncNote = 'Saving…';
		const r = await saveToAccount(c.portfolio, base);
		confirming = false;
		syncNote = r.ok
			? `Saved this browser's portfolio to account ${data.account?.handle}.`
			: r.error === 'signed-out'
				? 'Your session ended. Sign in again.'
				: r.error === 'conflict'
					? 'Your saved portfolio changed meanwhile (another tab or device), so nothing was replaced. Check it and try again.'
					: 'Could not save. Try again later.';
		if (r.ok || r.error === 'conflict') await invalidateAll();
	}

	let handleInput = $state<HTMLInputElement>();

	const count = (n: number) => `${n} ${n === 1 ? 'holding' : 'holdings'}`;
	const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Account · Leyden</title></svelte:head>

<div class="page" data-hydrated={hydrated}>
	<p class="kicker">Account</p>
	{#if !data.enabled}
		<h1 class="serif page-title">Accounts</h1>
		<p class="lede" data-testid="accounts-off">{NOT_SET_UP}</p>
		<p class="meta">Your portfolio still works: it stays in this browser.</p>
	{:else if data.unreachable}
		<h1 class="serif page-title">Your account can't be reached</h1>
		<p class="lede" role="status" data-testid="account-unreachable">
			Leyden's database is not answering, so your account can't be reached right now. Changes you make on this site stay
			in this browser only until it is back. Try again in a few minutes.
		</p>
		<form method="post" action={resolve('/auth/signout')}>
			<button class="btn" type="submit">Sign out of this browser</button>
		</form>
	{:else if !data.account}
		<h1 class="serif page-title">Sign in or create an account</h1>
		{#if data.deleted}<p role="status" data-testid="deleted">Your account and all its data have been deleted.</p>{/if}
		{#if data.signedOut === 'all'}
			<p role="status" data-testid="signed-out-note">Signed out on all your devices, including this one.</p>
		{:else if data.signedOut}
			<p role="status" data-testid="signed-out-note">
				Signed out. This browser shows its own portfolio again, the one it had before you signed in; what you changed
				while signed in is kept in your account.
			</p>
		{/if}
		<p class="lede">Sign in to save your portfolio across devices and to join the ranking.</p>
		<SignInForm next={data.next} />
	{:else}
		{@const a = data.account}
		<h1 class="serif page-title">Signed in as <span data-testid="account-handle">{a.handle}</span></h1>
		<div class="row">
			<form method="post" action={resolve('/auth/signout')}>
				<button class="btn" type="submit">Sign out</button>
			</form>
			<form method="post" action="?/signOutEverywhere" use:enhance>
				<button class="btn" type="submit">Sign out everywhere</button>
			</form>
		</div>

		<section class="rule" aria-labelledby="vis-h">
			<p class="kicker">Your visibility</p>
			<h2 id="vis-h" class="serif">{a.isPublic ? 'Public in the ranking' : 'Private by default'}</h2>
			<form method="post" action="?/visibility" class="row" role="group" aria-label="Visibility" use:enhance>
				<button class="btn" class:dark={!a.isPublic} name="public" value="0" aria-pressed={!a.isPublic}>Private</button>
				<button class="btn" class:dark={a.isPublic} name="public" value="1" aria-pressed={a.isPublic}>Public</button>
			</form>
			{#if a.isPublic}
				<!-- Saves on change, like the Private/Public buttons; without JavaScript the button below does it. -->
				<form method="post" action="?/mix" class="row" use:enhance>
					<label class="check">
						<input type="checkbox" name="show_mix" checked={a.showMix} onchange={(e) => e.currentTarget.form?.requestSubmit()} />Show my mix by area
					</label>
					<noscript><button class="btn" type="submit">Save mix setting</button></noscript>
				</form>
			{/if}
			{#if form?.visibilityError}<p class="error" role="alert">{form.visibilityError}</p>{/if}
			<p class="meta" data-testid="visibility-note">
				{#if a.isPublic}
					You appear in the ranking as {a.handle}{a.showMix ? ', with your mix by area.' : '. Your mix stays hidden.'}
					{#if !a.saved}Save a portfolio to your account to be ranked.{/if}
				{:else}
					Only you can see your portfolio. You are not in the ranking.
				{/if}
			</p>
			<p class="meta hair">Never shown to anyone: amounts, holdings, total value, email.</p>
		</section>

		<section class="rule" aria-labelledby="name-h">
			<p class="kicker">Your name</p>
			<h2 id="name-h" class="serif">Public name</h2>
			<form
				method="post"
				action="?/handle"
				class="row"
				use:enhance={() =>
					async ({ update, result }) => {
						await update({ reset: false });
						if (result.type === 'failure') handleInput?.focus();
					}}
			>
				<label>
					Name
					<input
						bind:this={handleInput}
						name="handle"
						defaultValue={form?.handle ?? a.handle}
						required
						minlength="3"
						maxlength="24"
						pattern={HANDLE_PATTERN}
						autocapitalize="none"
						spellcheck="false"
						aria-invalid={form?.handleError ? 'true' : undefined}
						aria-describedby={form?.handleError ? 'handle-error handle-hint' : 'handle-hint'}
					/>
				</label>
				<button class="btn" type="submit">Change name</button>
			</form>
			{#if form?.handleError}<p class="error" id="handle-error" role="alert">{form.handleError}</p>{/if}
			{#if form?.handleSaved}<p role="status">Name changed.</p>{/if}
			{#if isRandomHandle(a.handle)}
				<p data-testid="random-name">Leyden gave you the random name {a.handle} when you signed up. Change it to any name you like.</p>
			{/if}
			<p class="meta" id="handle-hint">3 to 24 lower-case letters, digits or underscores. Shown in the ranking if you are public.</p>
		</section>

		<section class="rule" aria-labelledby="saved-h">
			<p class="kicker">Your portfolio</p>
			<h2 id="saved-h" class="serif">Saved portfolio</h2>
			<p data-testid="saved-status">
				{#if a.unreadable}
					Your saved portfolio could not be read. It is kept as it is; remove it to start again.
				{:else if a.saved}
					Saved {when(a.saved.updatedAt)}, {a.saved.holdings} {a.saved.holdings === 1 ? 'holding' : 'holdings'}. Only you can read it.
				{:else}
					Nothing saved to your account yet. Signed in, what you enter under Your portfolio is saved here.
				{/if}
			</p>
			{#if offer}
				{@const c = offer}
				<div class="offer" data-testid="browser-copy">
					{#if c.accountHoldings === null}
						<p>This browser has a portfolio with {count(c.portfolio.holdings.length)}. It is not in your account unless you save it.</p>
						<button class="btn dark" type="button" onclick={() => saveLocal(c)}>Save this browser's portfolio to account {a.handle}</button>
					{:else if confirming}
						<p>
							Replace the {count(c.accountHoldings)} saved in account {a.handle} with this browser's {count(c.portfolio.holdings.length)}?
							The saved portfolio is not kept.
						</p>
						<div class="row">
							<button class="btn dark" type="button" onclick={() => saveLocal(c)}>Replace</button>
							<button class="btn" type="button" onclick={() => (confirming = false)}>Cancel</button>
						</div>
					{:else}
						<p>This browser has a different portfolio, with {count(c.portfolio.holdings.length)}.</p>
						<button class="btn" type="button" onclick={() => (confirming = true)}>Replace saved portfolio with this browser's</button>
					{/if}
					<p class="meta">Signed out, this browser shows its own portfolio; while you are signed in, Leyden shows your account's.</p>
				</div>
			{/if}
			{#if a.saved || a.unreadable}
				<form method="post" action="?/forgetPortfolio" class="row" use:enhance>
					<label class="check"><input type="checkbox" name="confirm" value="yes" required />Remove the copy saved in my account</label>
					<button class="btn" type="submit">Remove saved portfolio</button>
				</form>
			{/if}
			{#if form?.forgetError}<p class="error" role="alert">{form.forgetError}</p>{/if}
			{#if form?.forgotten}
				<p role="status" data-testid="forgotten">
					Saved portfolio removed. The copy in this browser, if any, is unchanged.{form.wasPublic
						? ' You are no longer in the ranking; save a portfolio again to be ranked.'
						: ''}
				</p>
			{/if}
			{#if syncNote}<p role="status" data-testid="sync-note">{syncNote}</p>{/if}
		</section>

		<section class="rule" aria-labelledby="del-h">
			<p class="kicker">Your data</p>
			<h2 id="del-h" class="serif">Delete account</h2>
			<p>Deletes your account, saved portfolio and sessions for good. The copy in this browser stays.</p>
			<form method="post" action="?/delete" class="row" use:enhance>
				<label class="check"><input type="checkbox" name="confirm" value="yes" required />I understand this cannot be undone</label>
				<button class="btn danger" type="submit">Delete my account and all data</button>
			</form>
			{#if form?.deleteError}<p class="error" role="alert">{form.deleteError}</p>{/if}
		</section>
	{/if}
</div>

<style>
	.page {
		padding-top: 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		align-items: flex-start;
	}
	section {
		align-self: stretch;
		padding-top: 20px;
		margin-top: 8px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	/* The rule spans the page as elsewhere; only the content keeps a reading measure. */
	section > * {
		max-width: 640px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 12px;
		align-items: flex-end;
	}
	label {
		font-size: var(--t-sm);
		font-weight: 600;
	}
	label input:not([type='checkbox']) {
		display: block;
		margin-top: 4px;
	}
	.check {
		display: flex;
		gap: 12px;
		align-items: center;
		font-weight: 400;
		min-height: 44px;
	}
	.check input {
		width: 20px;
		height: 20px;
		accent-color: var(--navy);
	}
	.error {
		color: var(--rust);
		font-weight: 600;
	}
	.danger {
		color: var(--rust);
		border-color: var(--rust);
	}
	.hair {
		padding-top: 12px;
	}
	.offer {
		display: flex;
		flex-direction: column;
		gap: 12px;
		align-items: flex-start;
	}
</style>
