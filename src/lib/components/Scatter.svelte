<script lang="ts" module>
	export interface Dot {
		key: string;
		name: string;
		/** Project pipeline or order backlog, GW. */
		x: number;
		/** Upside to the mean analyst target, %. */
		y: number;
		/** Market value, USD bn; sets the circle area. */
		size: number;
		color: string;
		href: string;
	}
</script>

<script lang="ts">
	import { linear, niceTicks, sqrtScale, sqrtTicks } from '#lib/chart.ts';
	import { capacity, signedPct, usdBn } from '#lib/format.ts';
	import { C } from './palette.ts';

	let { dots }: { dots: Dot[] } = $props();

	let width = $state(640);
	const w = $derived(Math.max(300, width));
	const h = $derived(w < 480 ? 300 : 340);
	const m = { l: 50, r: 16, t: 26, b: 40 };

	const yTicks = $derived(niceTicks(Math.min(0, ...dots.map((d) => d.y)), Math.max(1, ...dots.map((d) => d.y)), 5));
	const y = $derived(linear([yTicks[0], yTicks[yTicks.length - 1]], [h - m.b, m.t]));
	const maxR = $derived(w < 480 ? 18 : 26);
	// Square root, so one very large pipeline does not squeeze the rest into the left fifth. Inset by the largest
	// bubble, so bubbles at either end do not cover the axis labels.
	const xMax = $derived(niceTicks(0, Math.max(1, ...dots.map((d) => d.x)), 5).at(-1)!);
	const x = $derived(sqrtScale(xMax, [m.l + maxR, w - m.r - maxR]));
	// Ticks at least 48px apart, so neighbours such as 50 and 60 never crowd.
	const xTicks = $derived(sqrtTicks(xMax, x, 48));
	const k = $derived(maxR / Math.sqrt(Math.max(1e-9, ...dots.map((d) => d.size))));
	const radius = (d: Dot) => Math.max(5, Math.sqrt(d.size) * k);
	const bySize = $derived([...dots].sort((a, b) => b.size - a.size));
	/** A short name: the whole name when it is short, else its first word ("Adani", "LG"). */
	const tagOf = (name: string) => (name.length <= 11 ? name : name.split(' ')[0]);
	/**
	 * The largest circles carry a short name, 4 on wide screens and 2 on phones. A label that would overlap one already
	 * placed is left out; the readout names every circle.
	 */
	const labelled = $derived.by(() => {
		const placed: { x: number; y: number; w: number; d: Dot; tag: string }[] = [];
		for (const d of bySize.slice(0, w < 480 ? 2 : 4)) {
			const tag = tagOf(d.name), bw = tag.length * 7 + 6, cx = x(d.x), cy = y(d.y);
			if (placed.every((p) => Math.abs(p.x - cx) * 2 > p.w + bw || Math.abs(p.y - cy) > 16)) placed.push({ x: cx, y: cy, w: bw, d, tag });
		}
		return placed;
	});
	const byX = $derived([...dots].sort((a, b) => a.x - b.x || b.y - a.y));

	let hover: Dot | null = $state(null);
	let focused: string | null = $state(null);
	const line = (d: Dot) => `${d.name}: ${capacity(d.x)} pipeline, ${signedPct(d.y, 0)} to mean target, ${usdBn(d.size)} market value`;
</script>

<p class="readout" aria-live="polite">
	<strong>{#if hover}{line(hover)}{:else}<span class="label-long">Hover or focus a circle; select it to open the company.</span><span class="label-short">Tap a circle to open the company.</span>{/if}</strong>
</p>
<div class="frame" bind:clientWidth={width}>
	<svg viewBox="0 0 {w} {h}" role="group" aria-label="Scatter chart of companies by project pipeline and upside to the mean analyst target, circle size by market value. Each circle links to its company." data-testid="scatter">
		{#each yTicks as t (t)}
			<line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? C.grey : C.grid} />
			<text x={m.l - 6} y={y(t) + 4} class="tick" text-anchor="end">{t > 0 ? '+' : ''}{t}%</text>
		{/each}
		{#each xTicks as t (t)}
			<text x={x(t)} y={h - m.b + 16} class="tick" text-anchor="middle">{t}</text>
		{/each}
		<text x={(m.l + w - m.r) / 2} y={h - 6} class="axis" text-anchor="middle">Project pipeline or order backlog, GW (square-root scale)</text>
		<text x={m.l} y="12" class="axis">Upside to mean analyst target</text>
		<!-- Drawn largest first, so small circles stay visible on top. -->
		<g aria-hidden="true" class="dots">
			{#each bySize as d (d.key)}
				<circle cx={x(d.x)} cy={y(d.y)} r={radius(d)} fill={d.color} fill-opacity={hover?.key === d.key ? 0.95 : 0.6} stroke={hover?.key === d.key ? (focused === d.key ? 'var(--focus)' : C.ink) : C.paper} stroke-width={focused === d.key ? 3 : 2} />
			{/each}
			{#each labelled as l (l.d.key)}
				<text x={l.x} y={l.y + 4} class="tag" text-anchor="middle" data-testid="scatter-label">{l.tag}</text>
			{/each}
		</g>
		<!-- Links in order of position, so Tab moves left to right; each has a tap area of at least 24px. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the page passes resolved hrefs -->
		{#each byX as d (d.key)}
			<a
				href={d.href}
				aria-label={line(d)}
				onpointerenter={() => (hover = d)}
				onpointerleave={() => (hover = null)}
				onfocus={() => ((hover = d), (focused = d.key))}
				onblur={() => ((hover = null), (focused = null))}
			>
				<circle class="hit" cx={x(d.x)} cy={y(d.y)} r={Math.max(12, radius(d))} />
			</a>
		{/each}
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	</svg>
</div>

<style>
	.readout {
		font-size: var(--t-sm);
		min-height: 40px;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		font-family: var(--sans);
	}
	.tick {
		font-size: var(--t-xs);
		fill: var(--muted);
	}
	.axis {
		font-size: var(--t-xs);
		font-weight: 600;
		fill: var(--ink);
	}
	/* White with a dark outline, so it reads on any circle colour and over neighbours. */
	.tag {
		font-size: var(--t-xs);
		font-weight: 600;
		fill: #fff;
		paint-order: stroke;
		stroke: rgba(18, 18, 18, 0.55);
		stroke-width: 2.5px;
	}
	a:focus-visible {
		outline: none;
	}
	.dots {
		pointer-events: none;
	}
	.hit {
		fill: transparent;
		pointer-events: all;
	}
</style>
