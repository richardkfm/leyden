<!--
	What a page says about the account: an account that cannot be reached, a sign-out or deletion just done, and
	(signed in, with a backend) this browser's own portfolio on offer. Used on /portfolio and /account.
-->
<script lang="ts">
	import { page } from '$app/state';
	import type { AccountBackend } from '#lib/account-backend.ts';
	import BrowserCopyOffer from './BrowserCopyOffer.svelte';

	let { backend, handle, unreachable = false }: { backend: AccountBackend | null; handle?: string; unreachable?: boolean } = $props();

	const params = $derived(page.url.searchParams);
</script>

{#if unreachable}
	<p class="note warn" role="status" data-testid="account-unreachable">
		Your account can't be reached right now, so this page works as if you were signed out. Changes you make here stay
		in this browser only; they are not in your account.
	</p>
{:else if !backend && params.has('deleted')}
	<p class="note" role="status" data-testid="deleted">Your account and all its data have been deleted.</p>
{:else if !backend && params.get('signedout') === 'all'}
	<p class="note" role="status" data-testid="signed-out-note">Signed out on all your devices, including this one.</p>
{:else if !backend && params.has('signedout')}
	<p class="note" role="status" data-testid="signed-out-note">
		Signed out. This browser shows its own portfolio again, the one it had before you signed in. What you changed while
		signed in is kept in your account.
	</p>
{/if}

{#if backend}<BrowserCopyOffer {backend} {handle} />{/if}

<style>
	.note {
		max-width: 640px;
		font-size: var(--t-sm);
	}
	.warn {
		color: var(--rust);
	}
</style>
