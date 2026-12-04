<script lang="ts">
	let { dark = false }: { dark?: boolean } = $props();
</script>

<p class="disclaimer" class:dark data-testid="disclaimer">
	<strong>Informational only.</strong> Leyden shows figures and projections; it does not recommend buying or selling
	anything. Projections and analyst figures are often wrong. Do your own research or ask a licensed adviser.
</p>

<style>
	.disclaimer {
		font-size: var(--t-sm);
		line-height: 1.45;
		color: var(--muted);
		border-top: 1px solid var(--hair);
		padding-top: 12px;
	}
	.dark {
		color: var(--night-muted);
		border-color: var(--night-hair);
	}
</style>
