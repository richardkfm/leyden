<script lang="ts">
	let { show = true }: { show?: boolean } = $props();
</script>

{#if show}
	<span class="mock" data-testid="mock-badge" title="Generated figures, not real market data">Mock market data</span>
{/if}

<style>
	.mock {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--rust);
		border: 1px solid var(--rust);
		border-radius: 2px;
		padding: 2px 6px;
		white-space: nowrap;
	}
</style>
