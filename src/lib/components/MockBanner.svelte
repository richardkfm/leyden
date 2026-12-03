<script lang="ts">
	let { show = true }: { show?: boolean } = $props();
</script>

{#if show}
	<p class="mock" data-testid="mock-banner">
		<strong>Demo market data:</strong> prices, analyst targets and company capacity are generated, not real. Look-through
		results are illustrative until a real data provider is configured.
	</p>
{/if}

<style>
	.mock {
		font-size: 13px;
		line-height: 1.45;
		color: var(--ink);
		background: #f6ebe3;
		border-left: 3px solid var(--rust);
		padding: 8px 12px;
	}
	strong {
		color: var(--rust);
	}
</style>
