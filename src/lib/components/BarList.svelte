<script lang="ts">
	interface Row {
		label: string;
		value: number;
		text: string;
		color: string;
		/** Resolved link for the label. */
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
</script>

<ul class="bars" data-testid={testid}>
	{#each rows as r (r.label)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolved links -->
			<div class="line">{#if r.href}<a href={r.href}>{r.label}</a>{:else}<span>{r.label}</span>{/if}<strong>{r.text}</strong></div>
			<svg width="100%" {height} aria-hidden="true" preserveAspectRatio="none">
				{#if track}<rect width="100%" {height} fill={track} />{/if}
				<rect width="{pct(r.value)}%" {height} fill={r.color} />
			</svg>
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
	.line {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	strong {
		white-space: nowrap;
	}
	svg {
		display: block;
	}
</style>
