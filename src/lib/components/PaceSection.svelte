<script lang="ts">
	import type { Datum, Source } from '#lib/data.ts';
	import { latestGrowth, requiredRate, verdict } from '#lib/domain/scenario.ts';
	import ScenarioChart from './ScenarioChart.svelte';
	import SourceNote from './SourceNote.svelte';
	import { C } from './palette.ts';

	let { history, target, sources }: { history: Datum[]; target: Datum; sources: Source[] } = $props();

	const base = $derived(history[history.length - 1]);
	const lastGrowth = $derived(latestGrowth(history));
	const required = $derived(requiredRate(base, target));
	// The slider moves in steps of 0.1 percentage points, starting at the latest year's growth.
	let pct = $state(0);
	let touched = $state(false);
	const shown = $derived(touched ? pct : Math.round(lastGrowth * 1000) / 10);
	const v = $derived(verdict(base, shown / 100, target));
	const tw = (x: number) => x.toFixed(1) + ' ' + target.unit;
	const sentence = $derived(
		v.onTrack
			? `At ${shown.toFixed(1)}% a year the world reaches ${target.value} ${target.unit} in ${v.yearReached}.`
			: `At ${shown.toFixed(1)}% a year the world has ${tw(v.atTargetYear)} in ${target.year}, ${tw(v.shortfall)} short. ` +
					(v.yearReached === null ? 'The target is never reached.' : `The target is reached in ${v.yearReached}.`)
	);
</script>

<section id="pace" class="rule" aria-labelledby="pace-title">
	<div class="copy">
		<p class="kicker">Scenario</p>
		<h2 id="pace-title" class="serif">How fast does capacity have to grow?</h2>
		<p class="serif lede">Capacity grew {(lastGrowth * 100).toFixed(1)}% in {base.year}. <span class="js-only">Move the slider to test other rates.</span></p>
		<label for="rate" class="rate-label js-only">Annual growth, {base.year + 1}–{target.year}: <span class="serif big" data-testid="rate-value">{shown.toFixed(1)}%</span></label>
		<input
			id="rate"
			class="js-only"
			type="range"
			min="0"
			max="30"
			step="0.1"
			value={shown}
			aria-valuetext="{shown.toFixed(1)}% a year"
			oninput={(e) => {
				pct = Number(e.currentTarget.value);
				touched = true;
			}}
		/>
		<div class="hair verdict" data-testid="verdict">
			<p class="kicker" style:color={v.onTrack ? C.up : C.rust}>{v.onTrack ? 'On track' : 'Off track'}</p>
			<p class="serif">{sentence}</p>
		</div>
		<p class="meta">Needed: {(required * 100).toFixed(1)}% a year from {base.year} to reach {target.value} {target.unit} in {target.year}.</p>
		<SourceNote {sources} ids={[...history.map((h) => h.sourceId), target.sourceId]} home />
	</div>
	<div class="chart">
		<ScenarioChart {history} {target} rate={shown / 100} {required} unit={target.unit} />
	</div>
</section>

<style>
	section {
		border-top-width: 3px;
		padding: 20px 0 32px;
		display: flex;
		flex-wrap: wrap;
		gap: 24px 48px;
	}
	.copy {
		flex: 1 1 280px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.chart {
		flex: 2 1 520px;
		min-width: 0;
	}
	h2 {
		font-size: clamp(28px, 3.4vw, 38px);
		font-weight: 600;
		line-height: 1.1;
	}
	.lede {
		font-size: 17px;
		color: #333;
	}
	.rate-label {
		font-size: 13px;
		font-weight: 600;
	}
	.big {
		font-size: 26px;
	}
	input[type='range'] {
		width: 100%;
		height: 44px;
		accent-color: var(--navy);
		margin: 0;
	}
	.verdict {
		padding-top: 12px;
	}
	.verdict .serif {
		font-size: 19px;
		line-height: 1.35;
	}
	@media (max-width: 600px) {
		.chart {
			flex-basis: 100%;
		}
	}
</style>
