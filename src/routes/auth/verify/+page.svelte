<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { resolve } from '$app/paths';

	let { data, form } = $props();
	const refused = $derived(form?.error ?? data.refused);
	const again = $derived(resolve('/auth/request') + (data.next ? `?next=${encodeURIComponent(data.next)}` : ''));
</script>

<svelte:head>
	<title>Confirm sign-in · Leyden</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<p class="kicker">Account</p>
	<h1 class="serif page-title">Confirm sign-in</h1>
	{#if !data.accountsEnabled}
		<p data-testid="accounts-off">{NOT_SET_UP}</p>
	{:else if refused || !data.token}
		<p class="error lede" role="alert" data-testid="verify-refused">{refused}</p>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
		<p><a class="btn" href={again}>Email me a new link</a></p>
	{:else}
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
	.lede {
		max-width: 40em;
	}
	strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.error {
		color: var(--rust);
		font-weight: 600;
	}
</style>
