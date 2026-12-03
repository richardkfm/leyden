<script lang="ts">
	import { resolve } from '$app/paths';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Confirm sign-in · Leyden</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<p class="kicker">Account</p>
	<h1 class="serif">Confirm sign-in</h1>
	{#if !data.accountsEnabled}
		<p data-testid="accounts-off">Accounts are not set up on this server.</p>
	{:else if form?.error || !data.token}
		<p class="error" role="alert">{form?.error ?? 'This sign-in link is not valid. Ask for a new one.'}</p>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
		<p><a href={resolve('/auth/request')}>Email me a new link</a></p>
	{:else}
		<p class="lede">Press the button to finish signing in on this device.</p>
		<form method="post">
			<input type="hidden" name="token" value={data.token} />
			<button class="btn dark" type="submit">Sign in to Leyden</button>
		</form>
	{/if}
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 28px 24px 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
		align-items: flex-start;
	}
	h1 {
		font-size: clamp(28px, 3.4vw, 38px);
		font-weight: 600;
		line-height: 1.1;
	}
	.lede {
		font-family: var(--serif);
		font-size: 19px;
	}
	.error {
		color: var(--rust);
		font-weight: 600;
	}
</style>
