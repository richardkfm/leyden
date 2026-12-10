<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { onMount } from 'svelte';
	import { enhance, type ActionResult, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import AccountNotice from '#lib/components/AccountNotice.svelte';
	import BrowserCopyOffer from '#lib/components/BrowserCopyOffer.svelte';
	import SignInForm from '#lib/components/SignInForm.svelte';
	import { accountBackend } from '#lib/account-backend.ts';
	import { HANDLE_PATTERN, isRandomHandle } from '#lib/handle.ts';
	import { localBackend } from '#lib/portfolio-store.svelte.ts';
	import { nHoldings } from '#lib/format.ts';

	let { data, form } = $props();

	let hydrated = $state(false);
	// This browser's own portfolio is offered here as on /portfolio, even if declined there: this is where the saved
	// portfolio is managed. A save or a conflict reloads the page data, and with it the offer.
	const backend = accountBackend({ onStatus: () => {}, fallback: localBackend(), ignoreDeclined: true });
	onMount(() => {
		hydrated = true;
		return backend.watch?.(() => void invalidateAll());
	});
	// The saved portfolio's version, null if none; undefined when there is nothing to compare with.
	const savedAt = $derived(data.account && !data.account.unreadable ? (data.account.saved?.updatedAt ?? null) : undefined);
	$effect(() => {
		if (savedAt !== undefined) void backend.load().then((l) => l.commit?.());
	});

	let handleInput = $state<HTMLInputElement>();
	let forgottenLine = $state<HTMLElement>();
	// Gone once a portfolio is saved again, so it never contradicts the saved status.
	const forgotten = $derived(
		form?.forgotten && !data.account?.saved
			? `Saved portfolio removed. The copy in this browser, if any, is unchanged.${form.wasPublic ? ' You are no longer in the ranking; save a portfolio again to be ranked.' : ''}`
			: ''
	);

	/**
	 * use:enhance that keeps keyboard focus in place: after a successful action SvelteKit moves it to the top of the
	 * page. `to` picks another element for a result (the field after an error, the result line when the form is gone).
	 */
	function keepFocus(to?: (r: ActionResult) => HTMLElement | undefined): SubmitFunction {
		return () => {
			const active = document.activeElement;
			return async ({ update, result }) => {
				await update({ reset: false });
				const el = to?.(result) ?? (active instanceof HTMLElement && active.isConnected ? active : undefined);
				el?.focus();
			};
		};
	}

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
		<AccountNotice backend={null} />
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
			<form method="post" action="?/visibility" class="row" role="group" aria-label="Visibility" use:enhance={keepFocus()}>
				<button class="btn" class:dark={!a.isPublic} name="public" value="0" aria-pressed={!a.isPublic}>Private</button>
				<button class="btn" class:dark={a.isPublic} name="public" value="1" aria-pressed={a.isPublic}>Public</button>
			</form>
			{#if a.isPublic}
				<!-- Saves on change, like the Private/Public buttons; without JavaScript the button below does it. -->
				<form method="post" action="?/mix" class="row" use:enhance={keepFocus()}>
					<label class="check">
						<input type="checkbox" name="show_mix" checked={a.showMix} onchange={(e) => e.currentTarget.form?.requestSubmit()} />Show my mix by area
					</label>
					<noscript><button class="btn" type="submit">Save mix setting</button></noscript>
				</form>
			{/if}
			{#if form?.visibilityError}<p class="error" role="alert">{form.visibilityError}</p>{/if}
			<p class="meta" data-testid="visibility-note">
				{#if a.isPublic && a.saved}
					You appear in the ranking as {a.handle}{a.showMix ? ', with your mix by area.' : '. Your mix stays hidden.'}
				{:else if a.isPublic}
					You will appear in the ranking as {a.handle}{a.showMix ? ', with your mix by area,' : ''} once a portfolio is saved to
					your account.{a.showMix ? '' : ' Your mix stays hidden.'}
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
				use:enhance={keepFocus((r) => (r.type === 'failure' ? handleInput : undefined))}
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
			<p class="status" role="status">{form?.handleSaved ? 'Name changed.' : ''}</p>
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
					Saved {when(a.saved.updatedAt)}, {nHoldings(a.saved.holdings)}. Only you can read it.
				{:else}
					Nothing saved to your account yet. Signed in, what you enter under Your portfolio is saved here.
				{/if}
			</p>
			<BrowserCopyOffer {backend} handle={a.handle} declinable={false} level={3} />
			{#if a.saved || a.unreadable}
				<form method="post" action="?/forgetPortfolio" class="row" use:enhance={keepFocus((r) => (r.type === 'success' ? forgottenLine : undefined))}>
					<label class="check"><input type="checkbox" name="confirm" value="yes" required />Remove the copy saved in my account</label>
					<button class="btn" type="submit">Remove saved portfolio</button>
				</form>
			{/if}
			{#if form?.forgetError}<p class="error" role="alert">{form.forgetError}</p>{/if}
			<p class="status" role="status" tabindex="-1" bind:this={forgottenLine} data-testid="forgotten">{forgotten}</p>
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
	/* Status lines stay in the page so screen readers announce their text; out of the flow while empty. */
	.status:empty {
		position: absolute;
	}
</style>
