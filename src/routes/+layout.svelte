<script lang="ts">
	import '@fontsource/libre-franklin/400.css';
	import '@fontsource/libre-franklin/600.css';
	import '@fontsource/libre-franklin/700.css';
	import '@fontsource/newsreader/400.css';
	import '@fontsource/newsreader/600.css';
	import '@fontsource/newsreader/700.css';
	import '../app.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { data, children } = $props();

	const links = [
		{ href: resolve('/') + '#map', label: 'World' },
		{ href: resolve('/portfolio'), label: 'Your Portfolio' },
		{ href: resolve('/') + '#pace', label: 'Pace' },
		{ href: resolve('/ranking'), label: 'Ranking' },
		{ href: resolve('/') + '#mix', label: 'Supply and Demand' },
		{ href: resolve('/companies'), label: 'Companies' },
		{ href: resolve('/') + '#sources', label: 'Sources' }
	];
	const current = (href: string) => !href.includes('#') && page.url.pathname.startsWith(href) ? 'page' : undefined;
</script>

<svelte:head>
	<title>Leyden: who builds the power shift</title>
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
<div class="shell">
	<header>
		<div class="strip">
			<span class="date">{data.today}</span>
			<span><span class="wide">Open data.&nbsp;</span>Informational only<span class="wide">, not investment advice</span></span>
			{#if data.user}
				<form class="acct" method="post" action={resolve('/auth/signout')}>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
					<a href={resolve('/account')} data-testid="header-handle" aria-current={current(resolve('/account'))}>{data.user.handle}</a> · <button type="submit">Sign out</button>
				</form>
			{:else}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
				<a class="acct" href={resolve('/account')} aria-current={current(resolve('/account'))}>Sign in</a>
			{/if}
		</div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
		<a class="serif title" href={resolve('/')}>Leyden</a>
		<nav class="rule" aria-label="Sections">
			{#each links as l (l.label)}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
				<a href={l.href} aria-current={current(l.href)}>{l.label}</a>
			{/each}
		</nav>
	</header>
</div>

<main id="main">
	{@render children()}
</main>

<div class="shell">
	<footer class="hair meta">
		Leyden is free software under the GNU AGPL v3. Informational only: nothing here is a recommendation to buy or sell.
	</footer>
</div>

<style>
	.shell {
		max-width: 1200px;
		margin: 0 auto;
		padding: 0 24px;
	}
	header {
		text-align: center;
		padding-top: 22px;
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 4px 16px;
		font-size: 12px;
		color: var(--muted);
	}
	.acct {
		font-weight: 600;
		color: var(--ink);
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		min-height: 44px;
	}
	.acct a {
		color: var(--ink);
		text-decoration: none;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	a.acct {
		text-decoration: none;
	}
	a.acct[aria-current='page'],
	.acct a[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 6px;
	}
	.acct button {
		all: unset;
		cursor: pointer;
		text-decoration: underline;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	.acct button:focus-visible {
		outline: 2px solid var(--focus);
	}
	.title {
		display: block;
		font-size: clamp(38px, 6vw, 60px);
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.1;
		padding: 10px 0 14px;
		color: var(--ink);
		text-decoration: none;
	}
	nav {
		border-bottom: 3px double var(--ink);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 28px;
		font-size: 13px;
		font-weight: 600;
	}
	nav a {
		padding: 12px 0;
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	nav a[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 6px;
	}
	/* Phones: the strip fits on one line, so the header leaves room for content. */
	@media (max-width: 480px) {
		header {
			padding-top: 4px;
		}
		.date,
		.wide {
			display: none;
		}
		.title {
			padding: 2px 0 8px;
		}
	}
	footer {
		margin-top: 56px;
		padding: 16px 0 40px;
	}
	.skip {
		position: absolute;
		left: -9999px;
	}
	.skip:focus {
		left: 12px;
		top: 12px;
		background: var(--paper);
		padding: 8px 12px;
		z-index: 10;
	}
</style>
