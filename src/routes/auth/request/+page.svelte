<script lang="ts">
	import { resolve } from '$app/paths';
	import SignInForm from '#lib/components/SignInForm.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Sign in · Leyden</title></svelte:head>

<div class="page">
	<p class="kicker">Account</p>
	<h1 class="serif page-title">Sign in or create an account</h1>
	{#if !data.accountsEnabled}
		<p class="lede" data-testid="accounts-off">Accounts are not set up on this server.</p>
	{:else if form?.sent}
		<p class="lede" role="status" data-testid="check-inbox">
			Check your inbox. If the address can receive mail, a sign-in link is on its way. It works once, for 15 minutes.
		</p>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
		<p><a class="btn light another" href={resolve('/auth/request')}>Use another address</a></p>
	{:else}
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<SignInForm />
	{/if}
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 20px 24px 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.lede {
		font-family: var(--serif);
		font-size: 19px;
		max-width: 40em;
	}
	.another {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
	}
	.error {
		color: var(--rust);
		font-weight: 600;
	}
</style>
