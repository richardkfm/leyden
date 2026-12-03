<script lang="ts">
	import type { Datum, Source } from '#lib/data.ts';
	import { formatValue } from '#lib/domain/lenses.ts';
	import { num } from '#lib/format.ts';
	import { own } from '#lib/own.ts';
	import BarList from './BarList.svelte';
	import Donut from './Donut.svelte';
	import SourceNote from './SourceNote.svelte';
	import { C } from './palette.ts';

	let { world, sources }: { world: Record<string, Datum>; sources: Source[] } = $props();

	const gw = (v: number) => formatValue(v, 'GW');
	const pick = (prefix: string, names: Record<string, string>) =>
		Object.entries(names).flatMap(([k, label]) => {
			const d = own(world, prefix + k);
			return d ? [{ key: k, label, d }] : [];
		});

	const MIX = { solar: 'Solar', wind: 'Wind', hydro: 'Hydro', other: 'Other' };
	const MIX_COLORS: Record<string, string> = { solar: C.navy, hydro: C.blue, wind: C.teal, other: C.pale };
	const mix = $derived(pick('mix_', MIX).sort((a, b) => b.d.value - a.d.value));
	const mixTotal = $derived(mix.reduce((s, m) => s + m.d.value, 0));
	const mixYear = $derived(mix[0]?.d.year);

	const REGIONS = { china: 'China', eu: 'European Union', usa: 'United States', india: 'India', rest: 'Rest of world' };
	const added = $derived(pick('added_', REGIONS).sort((a, b) => (a.key === 'rest' ? 1 : b.key === 'rest' ? -1 : b.d.value - a.d.value)));
	const addedWorld = $derived(own(world, 'added_world'));
	let mode: 'gw' | 'share' = $state('gw');
	const addedRows = $derived(
		added.map((r) => ({
			label: r.label,
			value: r.d.value,
			text: mode === 'gw' || !addedWorld ? gw(r.d.value) : Math.round((r.d.value / addedWorld.value) * 100) + '%',
			color: r.key === 'china' ? C.navy : r.key === 'rest' ? C.pale : C.blue
		}))
	);

	const RACE = { demand_growth: 'New electricity demand', clean_growth: 'New clean generation (renewables and nuclear)', wind_solar_growth: 'of which wind and solar' };
	const race = $derived(
		Object.entries(RACE).flatMap(([k, label]) => {
			const d = own(world, k);
			return d ? [{ label: `${label}, ${d.year}`, value: d.value, text: num(d.value, 1) + ' ' + d.unit, color: k === 'demand_growth' ? C.rust : C.navy, d }] : [];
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
					slices={mix.map((m) => ({ label: m.label, value: m.d.value, text: gw(m.d.value), color: MIX_COLORS[m.key] }))}
					totalLabel="Total, end of {mixYear}"
					totalText={gw(mixTotal)}
					title="Donut chart of renewable capacity at the end of {mixYear} by technology"
				/>
				<SourceNote {sources} ids={mix.map((m) => m.d.sourceId)} lead="Hover or select a technology. End of {mixYear}." home />
			{:else}
				<p class="meta">No data.</p>
			{/if}
		</div>

		<div class="col" data-testid="chart-added">
			{#if addedWorld && added.length}
				<div class="head">
					<h3 class="serif">Who added the {gw(addedWorld.value)} in {addedWorld.year}</h3>
					<div class="toggle js-only" role="group" aria-label="Show additions as">
						<button class="btn" class:on={mode === 'gw'} aria-pressed={mode === 'gw'} onclick={() => (mode = 'gw')}>GW</button>
						<button class="btn" class:on={mode === 'share'} aria-pressed={mode === 'share'} onclick={() => (mode = 'share')}>Share</button>
					</div>
				</div>
				<BarList rows={addedRows} testid="added-bars" />
				<SourceNote
					{sources}
					ids={[...added.map((a) => a.d.sourceId), addedWorld.sourceId]}
					lead="Net additions, after retirements. Shares are of the world total. Rest of world is the world total less the regions above."
					home
				/>
			{:else}
				<h3 class="serif">Who added new capacity</h3>
				<p class="meta">No data.</p>
			{/if}
		</div>

		<div class="col" data-testid="chart-race">
			<h3 class="serif">The race against demand</h3>
			<p class="meta dark">Electricity added in a year, change against the year before</p>
			{#if race.length}
				<BarList rows={race} />
			{:else}
				<p class="meta">No data.</p>
			{/if}
			{#if spare}
				<p class="serif note">
					{spare.value >= 0
						? `Clean power covered ${spare.year}'s new demand with ${num(spare.value, 1)} ${spare.unit} to spare.`
						: `Clean power fell ${num(-spare.value, 1)} ${spare.unit} short of ${spare.year}'s new demand.`}
				</p>
			{/if}
			{#if race.length}<SourceNote {sources} ids={race.map((r) => r.d.sourceId)} home />{/if}
			<p class="meta">
				The IEA's demand forecast for 2026–2030 is published in a paid report, so it is left out here.
			</p>
		</div>

		<div class="col" data-testid="chart-batteries">
			<h3 class="serif">Battery storage</h3>
			<p class="serif note">
				We have found no free, openly licensed dataset of battery storage added by country yet. Rather than show figures we
				cannot source, this chart is left out until one is available.
			</p>
			<p class="meta">See <a href="#sources">Sources</a> for the datasets used.</p>
		</div>
	</div>
</section>

<style>
	section {
		border-top-width: 3px;
		padding: 20px 0 32px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	h2 {
		font-size: clamp(28px, 3.4vw, 38px);
		font-weight: 600;
		line-height: 1.1;
	}
	h3 {
		font-size: 20px;
		font-weight: 600;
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
		gap: 10px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.toggle {
		display: flex;
		gap: 4px;
	}
	.toggle .btn {
		background: #fff;
		color: var(--ink);
	}
	.toggle .btn.on {
		background: var(--ink);
		color: #fff;
	}
	.dark {
		color: #333;
	}
	.note {
		font-size: 16px;
		color: #333;
		/* When this column wraps to a full row on desktop, keep the line readable. */
		max-width: 65ch;
	}
</style>
