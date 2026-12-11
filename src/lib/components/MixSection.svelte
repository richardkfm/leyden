<script lang="ts">
	import type { Datum, Source } from '#lib/data.ts';
	import { formatValue, formatValues } from '#lib/domain/lenses.ts';
	import { measure, percents } from '#lib/format.ts';
	import { own } from '#lib/own.ts';
	import BarList from './BarList.svelte';
	import Donut from './Donut.svelte';
	import SourceNote from './SourceNote.svelte';
	import { C, GROUP_COLORS } from './palette.ts';
	import { resolve } from '$app/paths';

	let { world, sources }: { world: Record<string, Datum>; sources: Source[] } = $props();

	const gw = (v: number) => formatValue(v, 'GW');
	const pick = (prefix: string, names: Record<string, string>) =>
		Object.entries(names).flatMap(([k, label]) => {
			const d = own(world, prefix + k);
			return d ? [{ key: k, label, d }] : [];
		});

	const MIX = { solar: 'Solar', wind: 'Wind', hydro: 'Hydro', other: 'Other' };
	const MIX_COLORS: Record<string, string> = { solar: GROUP_COLORS.sol, hydro: C.blue, wind: GROUP_COLORS.win, other: C.pale };
	const mix = $derived(pick('mix_', MIX).sort((a, b) => b.d.value - a.d.value));
	const mixTotal = $derived(mix.reduce((s, m) => s + m.d.value, 0));
	const mixYear = $derived(mix[0]?.d.year);
	const mixTexts = $derived(formatValues(mix.map((m) => m.d.value), 'GW'));

	const REGIONS = { china: 'China', eu: 'European Union', usa: 'United States', india: 'India', rest: 'Rest of world' };
	const added = $derived(pick('added_', REGIONS).sort((a, b) => (a.key === 'rest' ? 1 : b.key === 'rest' ? -1 : b.d.value - a.d.value)));
	const addedWorld = $derived(own(world, 'added_world'));
	let mode: 'gw' | 'share' = $state('gw');
	const addedRows = $derived.by(() => {
		const texts = mode === 'gw' || !addedWorld ? formatValues(added.map((r) => r.d.value), 'GW') : percents(added.map((r) => r.d.value / addedWorld.value));
		return added.map((r, i) => ({
			label: r.label,
			value: r.d.value,
			text: texts[i],
			color: r.key === 'china' ? C.navy : r.key === 'rest' ? C.pale : C.blue
		}));
	});

	const RACE = { demand_growth: 'New electricity demand', clean_growth: 'New clean generation (renewables and nuclear)', wind_solar_growth: 'of which wind and solar' };
	const race = $derived(
		Object.entries(RACE).flatMap(([k, label]) => {
			const d = own(world, k);
			return d ? [{ label: `${label}, ${d.year}`, value: d.value, text: measure(d.value, d.unit), color: k === 'demand_growth' ? C.rust : C.navy, d }] : [];
		})
	);
	const clean = $derived(own(world, 'clean_growth'));
	const demand = $derived(own(world, 'demand_growth'));
	const spare = $derived(clean && demand && clean.unit === demand.unit ? { value: clean.value - demand.value, unit: clean.unit, year: demand.year } : null);
</script>

<section id="mix" class="rule" aria-labelledby="mix-title">
	<div>
		<p class="kicker">Supply and demand</p>
		<h2 id="mix-title" class="serif">What was built, where, and whether it kept up</h2>
	</div>
	<div class="grid">
		<div class="col" data-testid="chart-mix">
			<h3 class="serif">Installed capacity by technology</h3>
			{#if mix.length}
				<Donut
					slices={mix.map((m, i) => ({ label: m.label, value: m.d.value, text: mixTexts[i], color: MIX_COLORS[m.key] }))}
					totalLabel="Total, end of {mixYear}"
					totalText={gw(mixTotal)}
					title="Donut chart of renewable capacity at the end of {mixYear} by technology"
				/>
				<SourceNote {sources} ids={mix.map((m) => m.d.sourceId)} lead="Hover or select a technology. End of {mixYear}." />
			{:else}
				<p class="meta">No data.</p>
			{/if}
		</div>

		<div class="col" data-testid="chart-added">
			{#if addedWorld && added.length}
				<div class="head">
					<h3 class="serif">Who added the {gw(addedWorld.value)} in {addedWorld.year}</h3>
					<div class="seg js-only" role="group" aria-label="Show additions as">
						<button class="btn" aria-pressed={mode === 'gw'} onclick={() => (mode = 'gw')}>GW</button>
						<button class="btn" aria-pressed={mode === 'share'} onclick={() => (mode = 'share')}>Share</button>
					</div>
				</div>
				<BarList rows={addedRows} testid="added-bars" />
				<SourceNote
					{sources}
					ids={[...added.map((a) => a.d.sourceId), addedWorld.sourceId]}
					lead="Net additions, after retirements. Shares are of the world total. Rest of world is the world total less the regions above."
				/>
			{:else}
				<h3 class="serif">Who added new capacity</h3>
				<p class="meta">No data.</p>
			{/if}
		</div>

		<div class="col" data-testid="chart-race">
			<h3 class="serif">The race against demand</h3>
			<p class="meta">Electricity added in a year, change against the year before</p>
			{#if race.length}
				<BarList rows={race} />
			{:else}
				<p class="meta">No data.</p>
			{/if}
			{#if spare}
				<p class="note">
					{spare.value >= 0
						? `Clean power covered ${spare.year}'s new demand with ${measure(spare.value, spare.unit)} to spare.`
						: `Clean power fell ${measure(-spare.value, spare.unit)} short of ${spare.year}'s new demand.`}
				</p>
			{/if}
			{#if race.length}<SourceNote {sources} ids={race.map((r) => r.d.sourceId)} />{/if}
			<p class="meta">
				The IEA's demand forecast for 2026–2030 is published in a paid report, so it is left out here.
			</p>
		</div>

		<div class="col" data-testid="chart-batteries">
			<h3 class="serif">Battery storage</h3>
			<p class="note">
				We have found no free, openly licensed dataset of battery storage added by country yet. Rather than show figures we
				cannot source, this chart is left out until one is available.
			</p>
			<p class="meta">See <a href={resolve('/sources')}>Sources and methods</a> for the datasets used.</p>
		</div>
	</div>
</section>

<style>
	section {
		border-top-width: 3px;
		padding: 24px 0 32px;
		display: flex;
		flex-direction: column;
		gap: 24px;
	}
	.grid {
		display: flex;
		flex-wrap: wrap;
		gap: 32px 40px;
	}
	.col {
		flex: 1 1 260px;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.note {
		font-size: var(--t-md);
		color: var(--ink-2);
		/* When this column wraps to a full row on desktop, keep the line readable. */
		max-width: 65ch;
	}
</style>
