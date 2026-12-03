<script lang="ts">
	import { resolve } from '$app/paths';
	import { marketSourceNumber, type Source } from '#lib/data.ts';
	import type { MarketInfo } from '#lib/market.ts';

	interface Props {
		sources: Source[];
		/** Source ids of the rows the chart used. */
		ids: string[];
		/** Set when the chart shows figures from the market data provider. */
		market?: MarketInfo;
		/** On the home page the Sources list is on the same page. */
		home?: boolean;
		/** Text before the sources, e.g. "End of 2025." */
		lead?: string;
	}
	let { sources, ids, market, home = false, lead = '' }: Props = $props();

	const used = $derived([...new Set(ids)].flatMap((id) => sources.find((s) => s.id === id) ?? []));
	const href = (anchor: string) => (home ? '#' + anchor : resolve(`/#${anchor}`));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- hrefs are resolved in href() -->
<p class="meta source-note" data-testid="source-note">
	{lead}
	{used.length + (market ? 1 : 0) > 1 ? 'Sources' : 'Source'}:
	{#each used as s, i (s.id)}{i ? ', ' : ''}<a href={href(`src-${s.n}`)}>{s.publisher} [{s.n}]</a>{/each}{#if market}{used.length ? '; ' : ''}<a href={href(`src-${marketSourceNumber(sources)}`)}>{market.mock ? 'generated mock market data, not real' : 'market data from ' + market.provider} [{marketSourceNumber(sources)}]</a>{/if}.
</p>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.source-note {
		margin-top: 6px;
	}
</style>
