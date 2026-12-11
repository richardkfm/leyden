<script lang="ts">
	import { page } from '$app/state';
	import Disclaimer from '#lib/components/Disclaimer.svelte';
</script>

<svelte:head><title>Ranking · Leyden</title></svelte:head>

<div class="page">
	<p class="kicker">Ranking</p>
	<h1 class="serif page-title">Most wind and solar watts owned per €1,000 invested</h1>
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
		padding-top: 24px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.lede {
		max-width: 40em;
	}
</style>
