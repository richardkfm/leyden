<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { resolve } from '$app/paths';
	import type { Refusal } from './+page.server.ts';

	let { data, form } = $props();
	const refused = $derived(form?.refused ?? data.refused ?? (data.token ? null : 'invalid'));
	const again = $derived(resolve('/auth/request') + (data.next ? `?next=${encodeURIComponent(data.next)}` : ''));

	const REFUSED: Record<Refusal, { title: string; text: string; why?: string }> = {
		invalid: { title: 'This link no longer works', text: 'This sign-in link is invalid, already used or expired. Ask for a new one.' },
		'other-browser': {
			title: 'Open this link in the browser you asked from',
			text: 'This link was asked for in another browser or on another device, so it does not work here. Open it there, or ask for a new link in this browser.',
			why: 'A link works only where it was asked for, so nobody can sign you in to their account with a link they send you.'
		},
		unavailable: { title: 'Sign-in is unavailable', text: 'Sign-in is unavailable right now. Try the link again in a few minutes.' }
	};
</script>

<svelte:head>
	<title>Confirm sign-in · Leyden</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<p class="kicker">Account</p>
	{#if !data.accountsEnabled}
		<h1 class="serif page-title">Confirm sign-in</h1>
		<p data-testid="accounts-off">{NOT_SET_UP}</p>
	{:else if refused}
		{@const r = REFUSED[refused]}
		<h1 class="serif page-title">{r.title}</h1>
		<p class="lede" data-testid="verify-refused">{r.text}</p>
		{#if r.why}<p class="meta">{r.why}</p>{/if}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
		<p><a class="btn" href={again}>Email me a new link</a></p>
	{:else}
		<h1 class="serif page-title">Confirm sign-in</h1>
		<p class="lede">You are signing in as <strong data-testid="verify-email">{data.email}</strong>.</p>
		<p class="meta">Only continue if this is your address and you asked for a link just now.</p>
		<form method="post">
			<input type="hidden" name="token" value={data.token} />
			{#if data.next}<input type="hidden" name="next" value={data.next} />{/if}
			<button class="btn dark" type="submit">Sign in to Leyden</button>
		</form>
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
	.lede,
	.meta {
		max-width: 40em;
	}
	strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
