<script lang="ts">
	import { resolve } from '$app/paths';

	/** Numbers in the list on /sources. */
	let { n }: { n: (number | undefined)[] } = $props();
	const nums = $derived([...new Set(n.filter((x): x is number => !!x))]);
</script>

<!-- A footnote mark: [1] or [1, 3], each number linking to its entry on the Sources page. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved -->
{#if nums.length}<sup class="ref" class:multi={nums.length > 1}>[{#each nums as x, i (x)}{i ? ', ' : ''}<a href="{resolve('/sources')}#src-{x}" aria-label="Source {x}">{x}</a>{/each}]</sup>{/if}
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
	.ref {
		font-family: var(--sans);
		font-size: var(--t-xs);
		font-weight: 400;
		line-height: 0;
		letter-spacing: 0;
		white-space: nowrap;
		color: var(--muted);
		padding-left: 2px;
	}
	/* On a dark ground. */
	:global(#map) a {
		color: var(--night-link);
	}
	/* A tap area of at least 24px around each number, without moving the text. */
	a {
		position: relative;
		color: var(--navy);
		text-decoration: none;
	}
	a:hover {
		text-decoration: underline;
	}
	a::after {
		content: '';
		position: absolute;
		inset: -8px -9px;
	}
	/* Side by side, the areas must not cover each other's number. */
	.multi a::after {
		inset: -8px -4px;
	}
</style>
