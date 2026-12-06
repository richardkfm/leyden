<script lang="ts">
	import { NOT_SET_UP } from '#lib/site.ts';
	import { resolve } from '$app/paths';
	import SignInForm from '#lib/components/SignInForm.svelte';

	let { data, form } = $props();
	const next = $derived(form?.next ?? data.next);
	const again = $derived(resolve('/auth/request') + (next ? `?next=${encodeURIComponent(next)}` : ''));
</script>

<svelte:head><title>Sign in · Leyden</title></svelte:head>

<div class="page">
	<p class="kicker">Account</p>
	<h1 class="serif page-title">Sign in or create an account</h1>
	{#if !data.accountsEnabled}
		<p class="lede" data-testid="accounts-off">{NOT_SET_UP}</p>
	{:else if form?.sent}
		<div role="status" data-testid="check-inbox">
			<p class="lede">Check your inbox. If <strong data-testid="sent-to">{form.email}</strong> can receive mail, a sign-in link is on its way. It works once, for 15 minutes.</p>
			<p>Open the link in this browser, on this device: it does not work anywhere else.</p>
			<p class="meta">Not there after a minute or two? Look in your spam folder. You can ask for another link after a minute.</p>
		</div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
		<p><a class="btn" href={again}>Use another address</a></p>
	{:else}
		{#if data.user}
			<p class="lede" data-testid="signed-in-as">
				You are signed in as {data.user.handle}. <a href={resolve('/account')}>Go to your account</a>
			</p>
			<p>To sign in to another account, enter its address.</p>
		{/if}
		<SignInForm email={form?.email} error={form?.error} {next} />
	{/if}
</div>

<style>
	.page {
		padding-top: 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.lede {
		max-width: 40em;
	}
	strong {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
