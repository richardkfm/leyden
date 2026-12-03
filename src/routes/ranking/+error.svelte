<script lang="ts">
	import { page } from '$app/state';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
</script>

<svelte:head><title>Ranking · Leyden</title></svelte:head>

<div class="page">
	<p class="kicker">Ranking</p>
	<h1 class="serif">Most clean watts per €1,000 invested</h1>
	{#if page.status === 503}
		<p class="lede" role="alert" data-testid="ranking-unavailable">
			Ranking unavailable. The database cannot be reached right now; try again in a few minutes.
		</p>
	{:else}
		<p class="lede" role="alert">{page.error?.message ?? 'Something went wrong.'}</p>
	{/if}
	<Disclaimer />
</div>

<style>
	.page {
		max-width: 1200px;
		margin: 0 auto;
		padding: 28px 24px 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	h1 {
		font-size: clamp(28px, 3.4vw, 38px);
		font-weight: 600;
		line-height: 1.1;
	}
	.lede {
		font-family: var(--serif);
		font-size: 19px;
		max-width: 40em;
	}
</style>
