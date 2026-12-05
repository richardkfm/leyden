<script lang="ts">
	interface Row {
		label: string;
		value: number;
		text: string;
		color: string;
		/** Resolved link; the whole row becomes it. */
		href?: string;
	}
	interface Props {
		rows: Row[];
		/** Value of a full-width bar; defaults to the largest row. */
		max?: number;
		height?: number;
		/** Background track behind each bar, as in progress bars. */
		track?: string;
		testid?: string;
	}
	let { rows, max, height = 16, track, testid }: Props = $props();
	const top = $derived(max ?? Math.max(0, ...rows.map((r) => r.value)));
	const pct = (v: number) => (top > 0 && v > 0 ? Math.min(100, (v / top) * 100) : 0);
	// Linked rows are 44px touch targets; the others match them so the list keeps an even rhythm.
	const linked = $derived(rows.some((r) => r.href));
</script>

{#snippet body(r: Row)}
	<span class="line"><span class="label">{r.label}</span><strong>{r.text}</strong></span>
	<svg width="100%" {height} aria-hidden="true" preserveAspectRatio="none">
		{#if track}<rect width="100%" {height} fill={track} />{/if}
		<rect width="{pct(r.value)}%" {height} fill={r.color} />
	</svg>
{/snippet}

<ul class="bars" class:linked data-testid={testid}>
	{#each rows as r (r.label)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolved links -->
			{#if r.href}<a class="bar-row" href={r.href}>{@render body(r)}</a>{:else}<div class="bar-row">{@render body(r)}</div>{/if}
		</li>
	{/each}
</ul>

<style>
	.bars {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: var(--t-sm);
	}
	.bars.linked {
		gap: 0;
	}
	.bar-row {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.linked .bar-row {
		min-height: 44px;
		justify-content: center;
	}
	a.bar-row {
		color: inherit;
		text-decoration: none;
	}
	a.bar-row .label {
		color: var(--navy);
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.line {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 8px;
	}
	strong {
		white-space: nowrap;
	}
	svg {
		display: block;
	}
</style>
