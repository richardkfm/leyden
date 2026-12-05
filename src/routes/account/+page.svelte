<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import SignInForm from '#lib/components/SignInForm.svelte';
	import { HANDLE_PATTERN } from '#lib/handle.ts';
	import { STORAGE_KEY, parsePortfolio } from '#lib/portfolio.ts';
	import { saveToAccount } from '#lib/portfolio-sync.ts';

	let { data, form } = $props();

	let hydrated = $state(false);
	let syncNote = $state('');
	onMount(() => {
		hydrated = true;
	});

	function localPortfolio() {
		try {
			return parsePortfolio(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
		} catch {
			return null;
		}
	}

	async function saveLocal() {
		const p = localPortfolio();
		if (!p || p.holdings.length === 0) {
			syncNote = 'There is no portfolio in this browser yet. Enter one under Your Portfolio first.';
			return;
		}
		syncNote = 'Saving…';
		// Only into an empty account: a portfolio saved meanwhile (another tab) is never replaced.
		const r = await saveToAccount(p, null);
		syncNote = r.ok
			? 'Saved to your account.'
			: r.error === 'signed-out'
				? 'Your session ended. Sign in again.'
				: r.error === 'conflict'
					? 'Your account already has a saved portfolio; it was not replaced.'
					: 'Could not save. Try again later.';
		if (r.ok) await invalidateAll();
	}

	const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
</script>

<svelte:head><title>Account · Leyden</title></svelte:head>

<div class="page" data-hydrated={hydrated}>
	<p class="kicker">Account</p>
	{#if !data.enabled}
		<h1 class="serif page-title">Accounts</h1>
		<p class="lede" data-testid="accounts-off">Accounts are not set up on this server.</p>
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
		<p class="lede">Sign in to save your portfolio across devices and to join the ranking.</p>
		<SignInForm />
	{:else}
		{@const a = data.account}
		<h1 class="serif page-title">Signed in as <span data-testid="account-handle">{a.handle}</span></h1>
		<div class="row">
			<form method="post" action={resolve('/auth/signout')}>
				<button class="btn" type="submit">Sign out</button>
			</form>
			<form method="post" action="?/signOutEverywhere">
				<button class="btn" type="submit">Sign out everywhere</button>
			</form>
		</div>

		<section class="rule" aria-labelledby="vis-h">
			<p class="kicker">Your visibility</p>
			<h2 id="vis-h" class="serif">{a.isPublic ? 'Public in the ranking' : 'Private by default'}</h2>
			<form method="post" action="?/visibility" class="row" role="group" aria-label="Visibility">
				<button class="btn" class:dark={!a.isPublic} name="public" value="0" aria-pressed={!a.isPublic}>Private</button>
				<button class="btn" class:dark={a.isPublic} name="public" value="1" aria-pressed={a.isPublic}>Public</button>
			</form>
			{#if a.isPublic}
				<!-- Saves on change, like the Private/Public buttons; without JavaScript the button below does it. -->
				<form method="post" action="?/mix" class="row">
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
			<form method="post" action="?/handle" class="row">
				<label>
					Name
					<input name="handle" value={a.handle} required minlength="3" maxlength="24" pattern={HANDLE_PATTERN} autocapitalize="none" spellcheck="false" />
				</label>
				<button class="btn" type="submit">Change name</button>
			</form>
			{#if form?.handleError}<p class="error" role="alert">{form.handleError}</p>{/if}
			{#if form?.handleSaved}<p role="status">Name changed.</p>{/if}
			<p class="meta">3 to 24 lower-case letters, digits or underscores. Shown in the ranking if you are public.</p>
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
					Nothing saved to your account yet. Signed out, your portfolio lives only in this browser.
				{/if}
			</p>
			<div class="row">
				{#if !a.saved && !a.unreadable}
					<button class="btn dark" type="button" disabled={!hydrated} onclick={saveLocal}>Save my portfolio to my account</button>
				{/if}
				{#if a.saved || a.unreadable}
					<form method="post" action="?/forgetPortfolio">
						<button class="btn" type="submit">Remove saved portfolio</button>
					</form>
				{/if}
			</div>
			{#if syncNote}<p role="status" data-testid="sync-note">{syncNote}</p>{/if}
		</section>

		<section class="rule" aria-labelledby="del-h">
			<p class="kicker">Your data</p>
			<h2 id="del-h" class="serif">Delete account</h2>
			<p>Deletes your account, saved portfolio and sessions for good. The copy in this browser stays.</p>
			<form method="post" action="?/delete" class="row">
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
</style>
