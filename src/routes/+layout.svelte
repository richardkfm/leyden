<script lang="ts">
	import '@fontsource/libre-franklin/400.css';
	import '@fontsource/libre-franklin/600.css';
	import '@fontsource/newsreader/400.css';
	import '@fontsource/newsreader/600.css';
	import '../app.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { measure } from '#lib/format.ts';
	import { LICENCE_URL, SOURCE_CODE_URL } from '#lib/site.ts';
	import Wordmark from '#lib/components/Wordmark.svelte';

	let { data, children } = $props();

	const L = {
		world: { href: resolve('/'), label: 'World' },
		pace: { href: resolve('/') + '#pace', label: 'Pace' },
		mix: { href: resolve('/') + '#mix', label: 'Supply and demand' },
		companies: { href: resolve('/companies'), label: 'Companies' },
		portfolio: { href: resolve('/portfolio'), label: 'Your portfolio', short: 'Portfolio' },
		ranking: { href: resolve('/ranking'), label: 'Ranking' },
		account: { href: resolve('/account'), label: 'Account' },
		sources: { href: resolve('/sources'), label: 'Sources and methods' }
	};
	// Pages only, so the header fits one row on a phone and always shows where the user is; the home page's sections
	// (Pace, Supply and demand) are in its own index and the footer. Without accounts on this server, the ranking
	// and sign-in would lead to a "not set up" note: they are left out.
	const links = $derived([L.world, L.companies, L.portfolio, ...(data.accounts ? [L.ranking] : []), { ...L.sources, label: 'Sources' }]);
	const footer: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = $derived([
		{ title: 'Explore', links: [L.world, L.pace, L.mix, L.companies] },
		{ title: 'Your money', links: data.accounts ? [L.portfolio, L.ranking, L.account] : [L.portfolio] },
		{
			title: 'About',
			links: [L.sources, { href: SOURCE_CODE_URL, label: 'Source code', external: true }, { href: LICENCE_URL, label: 'Licence: GNU AGPL v3', external: true }]
		}
	]);
	const home = resolve('/');
	const current = (href: string) =>
		!href.includes('#') && (href === home ? page.url.pathname === home : page.url.pathname.startsWith(href)) ? 'page' : undefined;
</script>

<svelte:head>
	<title>Leyden: who builds the power shift</title>
	<meta
		name="description"
		content="Where the world builds renewable power, how far it is from {measure(data.target.value, data.target.unit)} by {data.target.year}, and who builds it."
	/>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Leyden" />
	<meta property="og:title" content="Leyden: who builds the power shift" />
	<meta property="og:image" content={new URL('/og.png', page.url.origin).href} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="leyden: who builds the power shift" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
<div class="shell">
	<header>
		<div class="strip">
			<span><span class="wide">Open data.&nbsp;</span>Informational only<span class="wide">, not investment advice</span></span>
			{#if data.user}
				<form class="acct" method="post" action={resolve('/auth/signout')}>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
					<a href={L.account.href} data-testid="header-handle" aria-current={current(L.account.href)}>{data.user.handle}</a> · <button type="submit">Sign out</button>
				</form>
			{:else if data.accounts}
				<!-- A signed-in user whose account cannot be reached right now is not asked to sign in again. -->
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
				<a class="acct" href={L.account.href} aria-current={current(L.account.href)}>{data.accountUnreachable ? 'Account' : 'Sign in'}</a>
			{/if}
		</div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
		<a class="title" href={resolve('/')}><Wordmark /></a>
		<nav class="rule" aria-label="Sections">
			{#each links as l (l.label)}
				{#if 'short' in l}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
					<a href={l.href} aria-current={current(l.href)} aria-label={l.label}><span class="label-long">{l.label}</span><span class="label-short">{l.short}</span></a>
				{:else}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
					<a href={l.href} aria-current={current(l.href)}>{l.label}</a>
				{/if}
			{/each}
		</nav>
	</header>
</div>

<main id="main">
	{@render children()}
</main>

<footer class="site-footer">
	<div class="shell">
		<div class="cols">
			<div class="about">
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
				<a class="mark" href={resolve('/')}><Wordmark /></a>
				<p>Where renewable capacity is built, how far the world is from its 2030 goal, and which listed companies build it.</p>
			</div>
			<nav class="menu" aria-label="Footer">
				{#each footer as col (col.title)}
					<div>
						<h2>{col.title}</h2>
						<ul>
							{#each col.links as l (l.label)}
								<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above, or external -->
								<li><a href={l.href} rel={l.external ? 'external' : undefined} aria-current={current(l.href)}>{l.label}</a></li>
							{/each}
						</ul>
					</div>
				{/each}
			</nav>
		</div>
		<div class="legal">
			<p>
			Informational only: nothing here is a recommendation to buy or sell. Leyden is free software under the GNU AGPL v3.
			Reference figures come from open datasets and market figures from the provider named in
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved -->
			<a href={L.sources.href}>Sources and methods</a>.
			</p>
		</div>
	</div>
</footer>

<style>
	header {
		text-align: center;
		padding-top: 20px;
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 4px 16px;
		font-size: var(--t-xs);
		color: var(--muted);
	}
	.acct {
		font-weight: 600;
		color: var(--ink);
		display: inline-flex;
		align-items: center;
		gap: 4px;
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
		min-width: 44px;
		justify-content: flex-end;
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
	/* Only as wide as the wordmark, so the blank band beside it is not a link. */
	.title {
		display: flex;
		width: fit-content;
		margin-inline: auto;
		justify-content: center;
		font-size: clamp(40px, 5vw, 56px);
		padding: 8px 0 12px;
		color: var(--ink);
	}
	header nav {
		border-bottom: 3px double var(--ink);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0 32px;
		font-size: var(--t-sm);
		font-weight: 600;
	}
	header nav a {
		min-width: 44px;
		justify-content: center;
		padding: 12px 0;
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}
	header nav a[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 6px;
	}
	/* Phones: the strip fits on one line, so the header leaves room for content. */
	@media (max-width: 480px) {
		header {
			padding-top: 4px;
		}
		.wide {
			display: none;
		}
		.title {
			padding: 0 0 8px;
		}
		/* One row: the five pages fit at 390 px; on a narrower screen the row scrolls rather than wraps. */
		header nav {
			gap: 0 12px;
			flex-wrap: nowrap;
			justify-content: space-between;
			overflow-x: auto;
			scrollbar-width: none;
		}
		header nav a {
			flex: none;
		}
	}
	@media (max-width: 370px) {
		header nav {
			gap: 0 8px;
		}
	}

	.site-footer {
		--focus: var(--accent);
		margin-top: 64px;
		background: var(--night);
		color: var(--night-ink-2);
		padding: 48px 0 32px;
		font-size: var(--t-sm);
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 2fr);
		gap: 32px 48px;
	}
	.mark {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: var(--t-xl);
		color: var(--night-ink);
		margin-bottom: 8px;
	}
	.about p {
		max-width: 36ch;
		color: var(--night-muted);
	}
	.menu {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 24px;
	}
	.menu h2 {
		font: 600 var(--t-sm) / 1.4 var(--sans);
		color: var(--night-ink);
		padding-bottom: 4px;
	}
	.menu ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.menu a {
		min-width: 44px;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--night-ink-2);
		text-decoration: none;
	}
	.mark:hover {
		color: #fff;
	}
	.menu a:hover {
		color: #fff;
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.menu a[aria-current='page'] {
		color: var(--night-ink);
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.legal a {
		color: inherit;
	}
	.legal {
		margin-top: 32px;
		padding-top: 16px;
		border-top: 1px solid var(--night-hair);
		font-size: var(--t-xs);
		color: var(--night-muted);
	}
	.legal p {
		max-width: 760px;
	}
	@media (max-width: 760px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 480px) {
		.site-footer {
			padding-top: 32px;
		}
		.menu {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 16px;
		}
		/* Explore is the longest list: it takes the left column, the other two stack beside it. */
		.menu > div:first-child {
			grid-row: span 2;
		}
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
