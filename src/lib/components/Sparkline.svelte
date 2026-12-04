<script lang="ts">
	import { linear, linePath } from '#lib/chart.ts';

	let { values, color, width = 72, height = 24 }: { values: number[]; color: string; width?: number; height?: number } = $props();
	const d = $derived.by(() => {
		const lo = Math.min(...values), hi = Math.max(...values);
		const x = linear([0, values.length - 1], [0, width]);
		const y = linear([lo, hi === lo ? lo + 1 : hi], [height - 2, 2]);
		return linePath(values.map((v, i) => [x(i), y(v)]));
	});
</script>

<svg viewBox="0 0 {width} {height}" {width} {height} aria-hidden="true"><path {d} fill="none" stroke={color} stroke-width="1.5" /></svg>
