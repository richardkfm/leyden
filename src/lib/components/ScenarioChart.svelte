<script lang="ts">
	import { linear, linePath, ticksUpTo } from '#lib/chart.ts';
	import { project, type Point } from '#lib/domain/scenario.ts';
	import { measure, rate as pct, tickDecimals } from '#lib/format.ts';
	import { C } from './palette.ts';

	interface Props {
		/** Built capacity by year, oldest first; the last year is the projection's base. */
		history: Point[];
		target: Point;
		/** Chosen and required yearly rates, as fractions. */
		rate: number;
		required: number;
		unit: string;
	}
	let { history, target, rate, required, unit }: Props = $props();

	const uid = $props.id();
	let width = $state(640);
	const w = $derived(Math.max(300, width));
	const h = $derived(w < 480 ? 250 : 300);
	const m = $derived({ l: 44, r: w < 480 ? 54 : 62, t: 14, b: 26 });

	const base = $derived(history[history.length - 1]);
	const first = $derived(history[0].year);
	const proj = $derived(project(base, rate, target.year));
	const need = $derived(project(base, required, target.year));
	// The axis ends at the first round value just above the target and the data (12 TW for 11.2 TW), so the curves use the height.
	const yTicks = $derived(ticksUpTo(Math.max(target.value, ...history.map((p) => p.value)) * 1.03));
	const yMax = $derived(yTicks[yTicks.length - 1]);
	const yDigits = $derived(tickDecimals(yTicks));
	const x = $derived(linear([first, target.year], [m.l, w - m.r]));
	const y = $derived(linear([0, yMax], [h - m.b, m.t]));
	const xTicks = $derived([...new Set([first, ...history.filter((p) => p.year % 5 === 0).map((p) => p.year), base.year, target.year])]);
	const years = $derived(Array.from({ length: target.year - first + 1 }, (_, i) => first + i));

	const path = (pts: Point[]) => linePath(pts.map((p) => [x(p.year), y(p.value)]));
	const end = $derived(proj[proj.length - 1].value);
	const fmt = (v: number) => measure(v, unit, 2);

	let hy: number | null = $state(null);
	const valueAt = (yr: number) => (yr <= base.year ? history.find((p) => p.year === yr)?.value : proj.find((p) => p.year === yr)?.value);
	const readout = $derived.by(() => {
		if (hy === null) return null;
		if (hy <= base.year) return `${hy}: built ${fmt(valueAt(hy)!)}`;
		return `${hy}: your scenario ${fmt(valueAt(hy)!)} · path to target ${fmt(need.find((p) => p.year === hy)!.value)}`;
	});

	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
		const px = ((e.clientX - r.left) / r.width) * w;
		const yr = Math.round(first + ((px - m.l) / (w - m.l - m.r)) * (target.year - first));
		hy = Math.min(target.year, Math.max(first, yr));
	}
	// A tap on a phone ends with pointerleave; keep its value on screen until the next tap.
	function leave(e: PointerEvent) {
		if (e.pointerType !== 'touch') hy = null;
	}
	function key(e: KeyboardEvent) {
		const cur = hy ?? base.year;
		const next = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: first, End: target.year }[e.key];
		if (next === undefined) return;
		e.preventDefault();
		hy = Math.min(target.year, Math.max(first, next));
	}

	// Keep the two end labels apart when the scenario ends near the target.
	const endY = $derived.by(() => {
		const ty = y(target.value), py = y(Math.min(end, yMax));
		return Math.abs(py - ty) < 14 ? (py > ty ? ty + 14 : ty - 14) : py;
	});
	const summary = $derived(
		`Line chart of world renewable capacity. Built ${fmt(history[0].value)} in ${first}, ${fmt(base.value)} in ${base.year}. ` +
			`At ${pct(rate)} a year it reaches ${fmt(end)} in ${target.year}; the target is ${fmt(target.value)}, ` +
			`which needs ${pct(required)} a year.`
	);
</script>

<p class="readout js-only" aria-live="polite" data-testid="scenario-readout"><strong
		>{#if readout}{readout}{:else}<span class="label-long">Hover the chart, or focus it and use the arrow keys, for yearly values.</span><span class="label-short">Tap the chart for yearly values.</span>{/if}</strong
	></p>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a focusable group the keyboard can explore, with a live readout above) -->
<div
	class="frame"
	bind:clientWidth={width}
	tabindex="0"
	role="group"
	aria-label="Scenario chart. Use the left and right arrow keys to read yearly values."
	onkeydown={key}
	onblur={() => (hy = null)}
>
	<svg viewBox="0 0 {w} {h}" role="img" aria-label={summary} onpointerdown={move} onpointermove={move} onpointerleave={leave} data-testid="scenario-chart">
		<defs>
			<clipPath id="{uid}-clip"><rect x={m.l - 4} y={m.t - 4} width={w - m.l - m.r + 8} height={h - m.t - m.b + 8} /></clipPath>
		</defs>
		{#each yTicks as t (t)}
			<line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={C.grid} />
			<text x={m.l - 6} y={y(t) + 4} class="tick" text-anchor="end">{measure(t, unit, yDigits)}</text>
		{/each}
		{#each xTicks as t (t)}
			<text x={x(t)} y={h - 6} class="tick" text-anchor="middle">{t}</text>
		{/each}
		<line x1={m.l} x2={w - m.r} y1={y(target.value)} y2={y(target.value)} stroke={C.rust} stroke-dasharray="6 4" stroke-width="1.5" />
		<text x={w - m.r + 4} y={y(target.value) + 4} class="end" fill={C.rust}>{measure(target.value, unit)}</text>
		<g clip-path="url(#{uid}-clip)" fill="none">
			<path d={path(need)} stroke={C.grey} stroke-width="1.5" stroke-dasharray="3 3" data-testid="path-needed" />
			<path d={path(proj)} stroke={C.blue} stroke-width="2.5" stroke-dasharray="8 4" data-testid="path-scenario" />
			<path d={path(history)} stroke={C.navy} stroke-width="3" />
		</g>
		<text x={w - m.r + 4} y={endY + 4} class="end" fill={C.blue}>{measure(end, unit)}</text>
		{#if hy !== null}
			{@const v = valueAt(hy)!}
			<line x1={x(hy)} x2={x(hy)} y1={m.t} y2={h - m.b} stroke={C.ink} />
			<circle cx={x(hy)} cy={y(Math.min(v, yMax))} r="5" fill={hy <= base.year ? C.navy : C.blue} stroke="#fff" stroke-width="2" />
		{/if}
	</svg>
</div>
<div class="key">
	<span><i style:background={C.navy}></i>Built</span>
	<span><i class="dash" style:border-color={C.blue}></i>Your scenario</span>
	<span><i class="dot" style:border-color={C.grey}></i>Path to target</span>
	<span><i class="dash" style:border-color={C.rust}></i>Target</span>
</div>
<details>
	<summary>Show the numbers</summary>
	<table>
		<thead><tr><th scope="col">Year</th><th scope="col">Built</th><th scope="col">Your scenario</th><th scope="col">Path to target</th></tr></thead>
		<tbody>
			{#each years as yr (yr)}
				<tr>
					<th scope="row">{yr}</th>
					<td>{yr <= base.year ? fmt(valueAt(yr)!) : ''}</td>
					<td>{yr > base.year ? fmt(valueAt(yr)!) : ''}</td>
					<td>{yr > base.year ? fmt(need.find((p) => p.year === yr)!.value) : ''}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</details>

<style>
	.readout {
		font-size: var(--t-sm);
		min-height: 40px;
	}
	.frame {
		width: 100%;
		overflow: hidden;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		font-family: var(--sans);
		touch-action: pan-y;
	}
	.tick {
		font-size: var(--t-xs);
		fill: var(--muted);
	}
	.end {
		font-size: var(--t-xs);
		font-weight: 600;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
		font-size: var(--t-xs);
		color: var(--ink-2);
	}
	.key i {
		display: inline-block;
		width: 18px;
		height: 3px;
		vertical-align: middle;
		margin-right: 8px;
	}
	.key i.dash,
	.key i.dot {
		height: 0;
		border-top: 3px dashed;
	}
	.key i.dot {
		border-top: 2px dotted;
	}
	details {
		margin-top: 8px;
		font-size: var(--t-sm);
	}
	/* list-item keeps the disclosure triangle; padding gives the 44px touch height. */
	summary {
		cursor: pointer;
		display: list-item;
		padding: 12px 0;
		line-height: 20px;
	}
	table {
		border-collapse: collapse;
		width: 100%;
	}
	th,
	td {
		text-align: right;
		padding: 4px 8px;
		border-bottom: 1px solid var(--hair);
	}
	th[scope='row'],
	th:first-child {
		text-align: left;
	}
</style>
