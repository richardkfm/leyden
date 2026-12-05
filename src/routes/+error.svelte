<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
	// SvelteKit's own messages ("Not Found", "Internal Error") say less than a sentence of ours.
	const message = $derived.by(() => {
		const m = page.error?.message;
		if (m && m !== 'Not Found' && m !== 'Internal Error') return m + '.';
		return missing ? 'There is no page at this address. It may have moved, or the link may be mistyped.' : 'The server could not show this page. Try again in a moment.';
	});
	const companyPage = $derived(page.url.pathname.startsWith(resolve('/companies') + '/'));
</script>

<svelte:head><title>{missing ? 'Page not found' : 'Something went wrong'} · Leyden</title></svelte:head>

<div class="page" data-testid="error-page">
	<p class="kicker">Error {page.status}</p>
	<h1 class="serif page-title">{missing ? 'Page not found' : 'Something went wrong'}</h1>
	<p class="lede">{message}</p>
	<nav class="ways" aria-label="Ways back">
		{#if companyPage}<a class="btn dark" href={resolve('/companies')}>All companies</a>{/if}
		<a class="btn" class:dark={!companyPage} href={resolve('/')}>Home</a>
		{#if !companyPage}<a class="btn" href={resolve('/companies')}>Companies</a>{/if}
		<a class="btn" href={resolve('/sources')}>Sources and methods</a>
	</nav>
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
	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 8px;
	}
</style>
