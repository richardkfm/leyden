<script lang="ts">
	import { tick } from 'svelte';
	import { GROUP_COLORS } from '#lib/components/palette.ts';
	import { GROUP_LABELS, type Area } from '#lib/domain/areas.ts';
	import type { Currency } from '#lib/domain/lookthrough.ts';
	import { STARTING_TARGETS, type MixRow } from '#lib/domain/targetmix.ts';
	import { money, share } from '#lib/format.ts';

	let {
		rows,
		sum,
		currency,
		empty = false,
		unclassified = 0,
		own,
		gaps,
		onstep,
		onreset
	}: {
		rows: MixRow[];
		sum: number;
		currency: Currency;
		/** True when nothing is held in the transition yet: then only the targets are shown, not a gap to them. */
		empty?: boolean;
		/** Share of the transition amount no area can be given to (fund holdings outside Leyden's list), 0..1. */
		unclassified?: number;
		/** True when the user has set targets of their own; until then the targets are neutral starting values. */
		own: boolean;
		/** True when the gaps to the targets and the amounts to match are shown (targetmix.showsGaps). */
		gaps: boolean;
		onstep: (area: Area, dir: 1 | -1) => void;
		/** Goes back to the starting values. */
		onreset: () => void;
	} = $props();

	let heading: HTMLHeadingElement | undefined = $state();

	// At 0% and 100% the buttons stay enabled (aria-disabled) and do nothing, so keyboard focus stays on them.
	function step(r: MixRow, dir: 1 | -1) {
		if (dir < 0 ? r.targetPct <= 0 : r.targetPct >= 100) return;
		onstep(r.area, dir);
	}

	// The reset button goes away with the own targets; focus moves to the heading rather than to the page.
	async function reset() {
		onreset();
		await tick();
		heading?.focus();
	}

	function delta(r: MixRow): string {
		const now = 'Now ' + Math.round(r.currentPct) + '%';
		if (!gaps) return now;
		if (r.status === 'on') return now + ' · on your target';
		const pts = Math.round(Math.abs(r.deltaPts)) + ' percentage points';
		return r.status === 'over'
			? `${now} · ${pts} over, ${money(-r.toMatch, currency, true)} above your own target`
			: `${now} · ${pts} under, ${money(r.toMatch, currency, true)} below your own target`;
	}
</script>

<div class="panel" data-testid="targetmix">
	<div class="head">
		<h2 class="serif" tabindex="-1" bind:this={heading}>{own ? 'Your mix against your own targets' : 'Your mix by area'}</h2>
		{#if own}
			<span class="sum" class:ok={sum === 100} data-testid="target-sum" role="status">
				{sum === 100 ? 'Targets add up to 100%' : `Targets add up to ${sum}%. Adjust to 100%`}
			</span>
		{:else}
			<span class="sum start" data-testid="target-sum" role="status">Starting values, not a recommendation</span>
		{/if}
	</div>
	<p class="meta">
		Bars show where you are. {#if own}The line marks the target you set; amounts compare your mix with it,
			<strong class="strong" data-testid="by-area">by area, not by stock</strong>.{:else}The lines mark equal starting values
			({STARTING_TARGETS.sol}% each), not a recommendation. Set your own targets with − and + to compare your mix with them,
			<strong class="strong" data-testid="by-area">by area, not by stock</strong>.{/if} This counts only the part of your portfolio in
		companies and funds on Leyden's list.
	</p>
	{#if own && !gaps && !empty}
		<p class="meta strong" data-testid="targets-not-100">Set targets that add up to 100% to see how far your mix is from them.</p>
	{/if}
	{#if own}
		<p><button type="button" class="btn" onclick={reset} data-testid="targets-reset">Back to starting values</button></p>
	{/if}
	{#if empty}
		<p class="meta strong" data-testid="targetmix-empty">Add holdings in listed companies or funds to compare your mix with these targets.</p>
	{/if}
	{#each rows as r (r.area)}
		{@const label = GROUP_LABELS[r.area]}
		<div class="row" data-testid="target-{r.area}">
			<div class="name">
				<p class="label">{label}</p>
				{#if !empty}<p class={['delta', gaps && r.status]}>{delta(r)}</p>{/if}
			</div>
			<div class="track" aria-hidden="true">
				<div class="fill" style:width="{Math.min(100, r.currentPct)}%" style:background={GROUP_COLORS[r.area]}></div>
				<div class="mark" style:left="{Math.min(100, r.targetPct)}%"></div>
			</div>
			<div class="step">
				<button type="button" class="btn" aria-label="Lower {label} target" aria-disabled={r.targetPct <= 0} onclick={() => step(r, -1)}>−</button>
				<span class="t tnum"><span class="visually-hidden">{label} target </span>{r.targetPct}%</span>
				<button type="button" class="btn" aria-label="Raise {label} target" aria-disabled={r.targetPct >= 100} onclick={() => step(r, 1)}>+</button>
			</div>
		</div>
	{/each}
	{#if !empty && unclassified >= 0.005}
		<div class="row unclassified" data-testid="target-unclassified">
			<div class="name">
				<p class="label">Not classified by area</p>
				<p class="delta">{share(unclassified)} of what you hold on Leyden's list is in fund holdings Leyden does not list. The shares above leave it out.</p>
			</div>
			<div class="track" aria-hidden="true"><div class="fill" style:width="{Math.min(100, unclassified * 100)}%"></div></div>
		</div>
	{/if}
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px;
		align-items: baseline;
	}
	.sum {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--rust);
	}
	.sum.ok {
		color: var(--up);
	}
	.sum.start {
		color: var(--muted);
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1.3fr) minmax(0, 2fr) 140px;
		gap: 12px;
		align-items: center;
		padding: 8px 0;
		border-top: 1px solid var(--hair);
	}
	.strong {
		color: var(--ink);
		font-weight: 600;
	}
	.label {
		font-size: var(--t-sm);
		font-weight: 600;
	}
	/* Over and under in one neutral colour: the words carry the direction, so neither reads as a signal. */
	.delta {
		font-size: var(--t-xs);
		font-weight: 600;
		color: var(--ink-2);
	}
	.delta.on {
		color: var(--up);
	}
	.unclassified .delta {
		color: var(--muted);
	}
	/* Grey: a gap in the data, not an area. */
	.unclassified .fill {
		background: var(--stone);
	}
	.track {
		position: relative;
		height: 16px;
		background: var(--track);
	}
	.fill {
		height: 16px;
	}
	.mark {
		position: absolute;
		top: -4px;
		width: 2px;
		height: 24px;
		background: var(--ink);
		margin-left: -1px;
	}
	.step {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
	}
	.step .btn {
		padding: 0;
		width: 44px;
		font-size: var(--t-md);
	}
	.t {
		font-size: var(--t-sm);
		font-weight: 600;
		width: 44px;
		text-align: center;
	}
	@media (max-width: 640px) {
		.row {
			grid-template-columns: minmax(0, 1fr) 140px;
			grid-template-areas: 'name step' 'track track';
			row-gap: 8px;
		}
		.name {
			grid-area: name;
		}
		/* No steppers in this row: its text takes the full width. */
		.unclassified .name {
			grid-column: 1 / -1;
		}
		.track {
			grid-area: track;
		}
		.step {
			grid-area: step;
		}
	}
</style>
