<script lang="ts">
	import type { Area, Currency } from '#lib/domain/lookthrough.ts';
	import { AREA_LABELS, type MixRow } from '#lib/domain/targetmix.ts';
	import { formatMoney } from '#lib/domain/units.ts';

	let {
		rows,
		sum,
		currency,
		empty = false,
		onstep
	}: {
		rows: MixRow[];
		sum: number;
		currency: Currency;
		/** True when nothing is held in the transition yet: then only the targets are shown, not a gap to them. */
		empty?: boolean;
		onstep: (area: Area, dir: 1 | -1) => void;
	} = $props();

	const COLOURS: Record<Area, string> = { own: '#12324F', sol: '#B86E00', win: '#2A7F8E', sto: '#4E7A1F', grid: '#7A4E8C' };

	function delta(r: MixRow): string {
		const now = 'Now ' + Math.round(r.currentPct) + '%';
		if (r.status === 'on') return now + ' · on target';
		const pts = Math.round(Math.abs(r.deltaPts)) + ' pts';
		return r.status === 'over'
			? `${now} · ${pts} over, ${formatMoney(-r.toMatch, currency)} above your own target`
			: `${now} · ${pts} under, ${formatMoney(r.toMatch, currency)} below your own target`;
	}
</script>

<div class="panel" data-testid="targetmix">
	<div class="head">
		<h2 class="serif">Your mix against your own target</h2>
		<span class="sum" class:ok={sum === 100} data-testid="target-sum" role="status">
			{sum === 100 ? 'Targets add up to 100%' : `Targets add up to ${sum}%. Adjust to 100%`}
		</span>
	</div>
	<p class="meta">
		Set the split you want across the transition. Bars show where you are; the line marks your target. Amounts compare your
		mix with that target, <strong class="strong" data-testid="by-area">by area, not by stock</strong>. They count only the part of your portfolio in companies and funds on Leyden's list.
	</p>
	{#if empty}
		<p class="meta strong" data-testid="targetmix-empty">Add holdings in listed companies or funds to compare your mix with these targets.</p>
	{/if}
	{#each rows as r (r.area)}
		{@const label = AREA_LABELS[r.area]}
		<div class="row" data-testid="target-{r.area}">
			<div class="name">
				<p class="label">{label}</p>
				{#if !empty}<p class="delta {r.status}">{delta(r)}</p>{/if}
			</div>
			<div class="track" aria-hidden="true">
				<div class="fill" style:width="{Math.min(100, r.currentPct)}%" style:background={COLOURS[r.area]}></div>
				<div class="mark" style:left="{Math.min(100, r.targetPct)}%"></div>
			</div>
			<div class="step">
				<button type="button" class="btn" aria-label="Lower {label} target" disabled={r.targetPct <= 0} onclick={() => onstep(r.area, -1)}>−</button>
				<span class="t"><span class="visually-hidden">{label} target </span>{r.targetPct}%</span>
				<button type="button" class="btn" aria-label="Raise {label} target" disabled={r.targetPct >= 100} onclick={() => onstep(r.area, 1)}>+</button>
			</div>
		</div>
	{/each}
</div>

<style>
	.panel {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px;
		align-items: baseline;
	}
	h2 {
		font-size: 24px;
		font-weight: 600;
		line-height: 1.2;
	}
	.sum {
		font-size: 13px;
		font-weight: 600;
		color: var(--rust);
	}
	.sum.ok {
		color: #1c6b3c;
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
		font-size: 14px;
		font-weight: 600;
	}
	.delta {
		font-size: 12px;
		font-weight: 600;
		color: var(--navy);
	}
	.delta.on {
		color: #1c6b3c;
	}
	.delta.over {
		color: #9a5b00;
	}
	.track {
		position: relative;
		height: 18px;
		background: #ece9e2;
	}
	.fill {
		height: 18px;
	}
	.mark {
		position: absolute;
		top: -4px;
		width: 2px;
		height: 26px;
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
		background: #fff;
		color: var(--ink);
		padding: 0;
		width: 44px;
		font-size: 16px;
	}
	.step .btn:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.t {
		font-size: 14px;
		font-weight: 700;
		width: 44px;
		text-align: center;
	}
	@media (max-width: 640px) {
		.row {
			grid-template-columns: minmax(0, 1fr) 140px;
			grid-template-areas: 'name step' 'track track';
			row-gap: 6px;
		}
		.name {
			grid-area: name;
		}
		.track {
			grid-area: track;
		}
		.step {
			grid-area: step;
		}
	}
</style>
