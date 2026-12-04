<script lang="ts">
	import type { Currency, LookThrough } from '#lib/domain/lookthrough.ts';
	import { formatEnergy, formatMoney, formatPower, formatShare } from '#lib/domain/units.ts';
	import MockBanner from '#lib/components/MockBanner.svelte';

	interface Benchmark {
		/** Watts per person. */
		w: number;
		targetTw: number;
		targetYear: number;
		population: number;
		targetRef: number;
		populationRef: number;
	}
	let { lt, currency, benchmark, mock }: { lt: LookThrough; currency: Currency; benchmark: Benchmark | null; mock: boolean } = $props();

	const pct = (v: number) => Math.round(v * 100) + '%';

	const share = $derived(benchmark ? lt.builtW / benchmark.w : 0);
</script>

<div class="panel" data-testid="lookthrough">
	<p class="kicker">Your look-through share</p>
	<div>
		<p class="serif big" data-testid="built-w">{formatPower(lt.builtW)}</p>
		<p class="meta">of clean capacity built or shipped by the companies you own, in proportion to your stake</p>
	</div>
	<MockBanner show={mock} />
	<div class="bench">
		{#if benchmark}
			<div class="row"><span>You, against the {benchmark.targetYear} target per person</span><strong data-testid="benchmark-pct">{formatShare(share)} of {formatPower(benchmark.w)}</strong></div>
			<div class="track" role="img" aria-label="{formatShare(share)} of the per-person share of the {benchmark.targetYear} target">
				<div class="fill" style:width="{Math.min(100, share * 100)}%"></div>
			</div>
			<p class="meta" data-testid="benchmark-framing">
				Your look-through share of built capacity, compared with an equal share of the {benchmark.targetYear} target per person.
				Most of the world's capacity is not owned through listed shares.
			</p>
			<p class="meta" data-testid="benchmark-note">
				{benchmark.targetTw} TW<sup><a href="#pf-src-{benchmark.targetRef}" aria-label="Source {benchmark.targetRef}">{benchmark.targetRef}</a></sup>
				shared by {(benchmark.population / 1e9).toFixed(1)} billion people<sup><a href="#pf-src-{benchmark.populationRef}" aria-label="Source {benchmark.populationRef}">{benchmark.populationRef}</a></sup>
				is about {formatPower(benchmark.w)} each.
			</p>
		{:else}
			<p class="meta">Per-person benchmark: no data.</p>
		{/if}
	</div>
	{#if lt.funds.length}
		<ul class="meta coverage" data-testid="fund-coverage">
			{#each lt.funds as f (f.ticker)}
				<li>Looked through: {pct(f.coverage)} of {f.ticker}'s weight; the rest is not counted.</li>
			{/each}
		</ul>
	{/if}
	<div class="grid hair">
		<div><p class="serif mid" data-testid="pipeline-w">{formatPower(lt.pipelineW)}</p><p class="meta">in their project pipelines</p></div>
		<div><p class="serif mid" data-testid="storage-wh">{formatEnergy(lt.storageWhPerYear)}</p><p class="meta">of battery storage a year</p></div>
		<div><p class="serif mid" data-testid="transition-share">{lt.total ? formatShare(lt.transition / lt.total) : '0%'}</p><p class="meta">of your money is in the transition</p></div>
		<div><p class="serif mid" data-testid="total">{formatMoney(lt.total, currency)}</p><p class="meta">total entered</p></div>
	</div>
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.big {
		font-size: 56px;
		font-weight: 600;
		line-height: 1;
	}
	.mid {
		font-size: 26px;
		font-weight: 600;
	}
	.bench {
		font-size: 13px;
	}
	.row strong {
		white-space: nowrap;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	.track {
		height: 10px;
		background: #ece9e2;
		margin: 2px 0 4px;
	}
	.fill {
		height: 10px;
		background: var(--navy);
	}
	.coverage {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.grid {
		padding-top: 12px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	sup a {
		font-size: 11px;
		padding: 0 1px;
	}
	/* A tap area of at least 24px around the footnote number, without moving the text. */
	sup a {
		position: relative;
	}
	sup a::after {
		content: '';
		position: absolute;
		inset: -6px -9px;
	}
</style>
