<script lang="ts">
	import { geoArea, geoCentroid, geoContains, geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
	import type { Feature, FeatureCollection, Geometry } from 'geojson';
	import { untrack } from 'svelte';
	import { feature } from 'topojson-client';
	import type { Topology } from 'topojson-specification';
	import topo from 'world-atlas/countries-110m.json';
	import { NO_DATA, NO_DATA_FILL } from '#lib/domain/lenses.ts';

	interface Props {
		/** Fill colour for a country, by ISO 3166 numeric code; NO_DATA_FILL draws the no-data hatch. */
		fillFor: (id: string) => string;
		/** Tooltip second line for a country. */
		describe: (id: string) => string;
		/** Display name from the data, if the country has a row. */
		nameFor: (id: string) => string | undefined;
		selected: string;
		/** Start facing the selected country (a link chose it) instead of the default view; later changes always turn to it. */
		faceSelected?: boolean;
		onselect: (id: string) => void;
	}
	let { fillFor, describe, nameFor, selected, faceSelected = false, onselect }: Props = $props();

	type Country = Feature<Geometry, { name: string }>;
	const t = topo as unknown as Topology;
	const all = (feature(t, t.objects.countries) as FeatureCollection<Geometry, { name: string }>).features;
	// A few areas (Kosovo, N. Cyprus, Somaliland) have no ISO code: drawn without data, never selectable.
	const countries = all.filter((f): f is Country & { id: string } => typeof f.id === 'string');
	const uncoded = all.filter((f) => typeof f.id !== 'string');
	// As in the prototype: meridians every 30°, parallels at ±30° and ±60°.
	const graticule = geoGraticule().extentMajor([[-180, -80], [180, 80.001]]).extentMinor([[-180, -60], [180, 60.001]]).step([30, 30]).stepMajor([30, 30])();

	let canvas: HTMLCanvasElement | undefined = $state();
	let hover: { id: string; name: string; x: number; y: number } | null = $state(null);

	/** Rotation that puts a country in the middle of the globe, or null for an unknown code. */
	function facing(id: string): [number, number] | null {
		const f = countries.find((c) => c.id === id);
		if (!f) return null;
		// The largest part, so that Alaska or French Guiana do not pull the view off the country.
		const g = f.geometry;
		const part: Geometry = g.type === 'MultiPolygon' ? { type: 'Polygon', coordinates: g.coordinates.reduce((a, b) => (geoArea({ type: 'Polygon', coordinates: b }) > geoArea({ type: 'Polygon', coordinates: a }) ? b : a)) } : g;
		const [lon, lat] = geoCentroid(part);
		return [-lon, Math.max(-60, Math.min(60, -lat))];
	}
	// The default view is centred on 70°E 18°N, as in the prototype.
	const projection = geoOrthographic().rotate(untrack(() => (faceSelected ? facing(selected) : null)) ?? [-70, -18]);
	/** Where the globe is turning to after the selection changed; the spin resumes once it is there. */
	let turnTo: [number, number] | null = null;
	let shown = untrack(() => selected);
	$effect(() => {
		if (selected === shown) return;
		shown = selected;
		turnTo = facing(selected);
	});
	let drag: { sx: number; sy: number; x: number; y: number; moved: boolean } | null = null;
	let pointerOver = false;
	/** Where the pointer last rested on the canvas, so the tooltip can follow the globe turning beneath it. */
	let pointer: { x: number; y: number } | null = null;
	let visible = true;
	let dirty = true;

	$effect(() => {
		// Redraw when inputs change.
		void fillFor;
		void selected;
		void hover;
		dirty = true;
	});

	$effect(() => {
		const cv = canvas;
		if (!cv) return;
		const still = window.matchMedia('(prefers-reduced-motion: reduce)');
		let raf = 0;
		const loop = () => {
			if (turnTo && !drag) {
				const [x, y] = projection.rotate();
				const dx = ((((turnTo[0] - x) % 360) + 540) % 360) - 180, dy = turnTo[1] - y;
				const k = still.matches || Math.hypot(dx, dy) < 0.5 ? 1 : 0.12;
				projection.rotate([x + dx * k, y + dy * k, 0]);
				if (k === 1) turnTo = null;
				if (pointer) hoverAt(pointer.x, pointer.y);
				dirty = true;
			} else if (visible && !drag && !pointerOver && !still.matches) {
				const r = projection.rotate();
				projection.rotate([r[0] + 0.12, r[1], r[2]]);
				dirty = true;
			}
			if (dirty) draw(cv);
			raf = requestAnimationFrame(loop);
		};
		const ro = new ResizeObserver(() => (dirty = true));
		ro.observe(cv);
		const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
		io.observe(cv);
		raf = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
			io.disconnect();
		};
	});

	let hatch: { dpr: number; pattern: CanvasPattern } | null = null;
	/** The no-data hatch, drawn at device pixels so its lines stay sharp. */
	function noDataPattern(x: CanvasRenderingContext2D, dpr: number): CanvasPattern | string {
		if (hatch?.dpr === dpr) return hatch.pattern;
		const s = Math.round(NO_DATA.step * dpr);
		const tile = document.createElement('canvas');
		tile.width = tile.height = s;
		const t = tile.getContext('2d');
		if (!t) return NO_DATA.ground;
		t.fillStyle = NO_DATA.ground;
		t.fillRect(0, 0, s, s);
		t.strokeStyle = NO_DATA.line;
		t.lineWidth = dpr;
		t.beginPath();
		// One diagonal, plus its two corner pieces, so the tiles join into unbroken lines.
		for (const o of [-s, 0, s]) {
			t.moveTo(o - 1, s + 1);
			t.lineTo(o + s + 1, -1);
		}
		t.stroke();
		// A pattern copies the tile when it is made, so it is made after drawing.
		const pattern = x.createPattern(tile, 'repeat');
		if (!pattern) return NO_DATA.ground;
		pattern.setTransform(new DOMMatrix().scale(1 / dpr));
		hatch = { dpr, pattern };
		return pattern;
	}

	function geometry(cv: HTMLCanvasElement) {
		const w = cv.clientWidth;
		return { w, R: (w / 2) * 0.94, c: w / 2 };
	}

	function draw(cv: HTMLCanvasElement) {
		dirty = false;
		const { w, R, c } = geometry(cv);
		if (!w) return;
		const dpr = window.devicePixelRatio || 1;
		if (cv.width !== Math.round(w * dpr)) {
			cv.width = Math.round(w * dpr);
			cv.height = Math.round(w * dpr);
		}
		const x = cv.getContext('2d');
		if (!x) return;
		x.setTransform(dpr, 0, 0, dpr, 0, 0);
		x.clearRect(0, 0, w, w);
		projection.scale(R).translate([c, c]);
		const path = geoPath(projection, x);

		const halo = x.createRadialGradient(c, c, R * 0.9, c, c, R * 1.07);
		halo.addColorStop(0, 'rgba(110,170,240,0.35)');
		halo.addColorStop(1, 'rgba(110,170,240,0)');
		x.beginPath();
		x.arc(c, c, R * 1.07, 0, Math.PI * 2);
		x.fillStyle = halo;
		x.fill();

		const ocean = x.createRadialGradient(c - R * 0.35, c - R * 0.35, R * 0.1, c, c, R);
		ocean.addColorStop(0, '#1B3350');
		ocean.addColorStop(1, '#0F1D2E');
		x.beginPath();
		x.arc(c, c, R, 0, Math.PI * 2);
		x.fillStyle = ocean;
		x.fill();

		x.beginPath();
		path(graticule);
		x.strokeStyle = 'rgba(255,255,255,0.07)';
		x.lineWidth = 0.6;
		x.stroke();

		x.strokeStyle = '#0E1621';
		x.lineWidth = 0.5;
		const noData = noDataPattern(x, dpr);
		for (const f of [...countries, ...uncoded]) {
			const fill = typeof f.id === 'string' ? fillFor(f.id) : NO_DATA_FILL;
			x.beginPath();
			path(f);
			x.fillStyle = fill === NO_DATA_FILL ? noData : fill;
			x.fill();
			x.stroke();
		}
		x.strokeStyle = '#FFFFFF';
		x.lineWidth = 1.6;
		for (const f of countries) {
			if (f.id !== selected && f.id !== hover?.id) continue;
			x.beginPath();
			path(f);
			x.stroke();
		}

		x.beginPath();
		x.arc(c, c, R, 0, Math.PI * 2);
		x.strokeStyle = 'rgba(150,200,255,0.35)';
		x.lineWidth = 1;
		x.stroke();
	}

	function hit(px: number, py: number): Country | null {
		const ll = projection.invert?.([px, py]);
		if (!ll) return null;
		const { R, c } = geometry(canvas!);
		if (Math.hypot(px - c, py - c) > R) return null;
		return countries.find((f) => geoContains(f, ll)) ?? null;
	}

	function down(e: PointerEvent) {
		drag = { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: false };
		canvas?.setPointerCapture(e.pointerId);
	}

	function move(e: PointerEvent) {
		pointerOver = e.pointerType === 'mouse';
		const rect = canvas!.getBoundingClientRect();
		if (drag) {
			const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
			if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) drag.moved = true;
			const r = projection.rotate();
			projection.rotate([r[0] + dx * 0.35, Math.max(-70, Math.min(70, r[1] - dy * 0.35)), r[2]]);
			drag.x = e.clientX;
			drag.y = e.clientY;
			dirty = true;
		}
		pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
		hoverAt(pointer.x, pointer.y);
	}

	function hoverAt(px: number, py: number) {
		const f = hit(px, py);
		const id = f?.id as string | undefined;
		if (id === hover?.id && px === hover?.x && py === hover?.y) return;
		hover = f ? { id: id!, name: nameFor(id!) ?? f.properties.name, x: px, y: py } : null;
	}

	function up(e: PointerEvent) {
		if (drag && !drag.moved) {
			const rect = canvas!.getBoundingClientRect();
			const f = hit(e.clientX - rect.left, e.clientY - rect.top);
			if (f) onselect(f.id as string);
		}
		drag = null;
	}

	function leave() {
		pointerOver = false;
		pointer = null;
		drag = null;
		hover = null;
	}
</script>

<div class="globe js-only">
	<p class="visually-hidden">Rotating globe coloured by the selected map layer. Drag to turn and select a country, or use the country list.</p>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={leave}
		onpointerleave={leave}
	></canvas>
	{#if hover}
		<div class="tip" style:left="{hover.x}px" style:top="{hover.y}px">
			<strong>{hover.name}</strong><br />{describe(hover.id)}
		</div>
	{/if}
</div>

<style>
	.globe {
		position: relative;
	}
	canvas {
		width: 100%;
		aspect-ratio: 1 / 1;
		display: block;
		cursor: grab;
		/* Vertical swipes still scroll the page on phones; horizontal drags turn the globe. */
		touch-action: pan-y;
	}
	canvas:active {
		cursor: grabbing;
	}
	.tip {
		position: absolute;
		transform: translate(-50%, -120%);
		background: var(--night-ink);
		color: var(--night);
		padding: 8px 12px;
		font-size: var(--t-xs);
		pointer-events: none;
		white-space: nowrap;
		border-radius: var(--radius);
	}
</style>
