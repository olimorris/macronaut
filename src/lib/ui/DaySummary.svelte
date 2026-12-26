<!-- A day's totals: the ring and macros, the other nutrients and the last 7 days. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DayData } from '#lib/server/offline/days.ts';
	import CalorieRing from './CalorieRing.svelte';
	import ChevronIcon from './ChevronIcon.svelte';
	import { dateTitle, fine } from './format.ts';
	import MacroBar from './MacroBar.svelte';
	import type { Total } from './nutrition.ts';
	import WeekChart from './WeekChart.svelte';
	import { weightText } from './weight.ts';

	interface Props {
		data: DayData;
		/** The day was never loaded, so only what's waiting on this device is known. */
		partial?: boolean;
		/** False when a saved week no longer ends today. */
		endsToday?: boolean;
	}

	let { data, partial = false, endsToday = true }: Props = $props();

	// Tapping the ring swaps it for now. It doesn't change the setting.
	let showEaten = $derived(data.showEaten);

	const MACROS = [
		['protein', 'Protein'],
		['carbs', 'Carbs'],
		['fat', 'Fat']
	] as const;

	const OTHERS = [
		['saturatedFat', 'Saturated fat'],
		['sugar', 'Sugar'],
		['fibre', 'Fibre'],
		['salt', 'Salt']
	] as const;

	const QUIET = [
		['alcohol', 'Alcohol', 'g'],
		['caffeine', 'Caffeine', 'mg']
	] as const;

	/** Shown as a sum that not every entry is in. A sum of zero says nothing, so it's "Unknown". */
	const isPart = ({ value, incomplete }: Total) => incomplete && value > 0;
</script>

<aside aria-label="Day summary">
	<div class="numbers">
		<div class="phone-only">
			<CalorieRing
				eaten={data.totals.calories.value}
				incomplete={data.totals.calories.incomplete}
				target={data.targets.calories}
				bind:showEaten
			/>
		</div>
		<div class="wide-only">
			<CalorieRing
				size="desktop"
				eaten={data.totals.calories.value}
				incomplete={data.totals.calories.incomplete}
				target={data.targets.calories}
				bind:showEaten
			/>
		</div>
		<div class="macros">
			{#each MACROS as [macro, label] (macro)}
				<MacroBar
					name={label}
					colour={macro}
					amount={Math.round(data.totals[macro].value)}
					incomplete={data.totals[macro].incomplete}
					target={data.targets[macro]}
				/>
			{/each}
		</div>
	</div>

	{#if !data.hasGoal && !partial}
		<p class="quiet">
			No targets for this day. <a href={resolve('/settings')}>Set your daily targets</a>
		</p>
	{/if}

	<details class="others">
		<summary>Saturated fat, sugar, fibre, salt, alcohol and caffeine</summary>
		<dl>
			{#each OTHERS as [nutrient, label] (nutrient)}
				<div>
					<dt>{label}</dt>
					<dd>
						{fine(data.totals[nutrient].value)} g{data.totals[nutrient].incomplete
							? ', incomplete'
							: ''}
					</dd>
				</div>
			{/each}
			{#each QUIET as [nutrient, label, unit] (nutrient)}
				{const total = $derived(data.totals[nutrient])}
				<div>
					<dt>{label}</dt>
					<dd>
						{total.incomplete && !isPart(total) ? 'Unknown' : `${fine(total.value)} ${unit}`}
					</dd>
				</div>
			{/each}
		</dl>
		{#if QUIET.some(([nutrient]) => isPart(data.totals[nutrient]))}
			<p class="quiet">Alcohol and caffeine count only the foods that list them.</p>
		{/if}
	</details>

	<!-- A day that was never loaded can't say there are none. -->
	{#if data.weight || !partial}
		<a class="weight" href={resolve('/weight')}>
			{#if data.weight}
				<span>
					Weight <span class="quiet">{dateTitle(data.weight.day, data.today)}</span>
				</span>
				<span class="latest">{weightText(data.weight.kg, data.weightUnit)}</span>
			{:else}
				<span>Add your weight</span>
			{/if}
			<ChevronIcon direction="right" />
		</a>
	{/if}

	<div class="week">
		<WeekChart days={data.week} average={data.average} {endsToday} />
	</div>
</aside>

<style>
	aside,
	.numbers {
		display: flex;
		gap: var(--space-6);
	}

	aside {
		flex-direction: column;
		min-width: 0;
	}

	.numbers {
		align-items: center;
	}

	.macros {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}

	.quiet {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.others {
		font-size: var(--text-base);
	}

	.others summary {
		/* A list item, so it keeps the marker that shows it opens. */
		display: list-item;
		min-height: var(--tap);
		padding: var(--space-3) 0;
		color: var(--color-quiet);
		cursor: pointer;
	}

	.weight {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		color: var(--color-text);
		font-size: var(--text-base);
		text-decoration: none;
	}

	.weight > :first-child {
		flex: 1;
		min-width: 0;
	}

	.weight .latest {
		font-weight: 600;
		white-space: nowrap;
	}

	.weight > :global(svg) {
		flex: none;
		color: var(--color-quiet);
	}

	dl {
		margin: 0;
	}

	dl div {
		display: flex;
		justify-content: space-between;
		padding: var(--space-2) 0;
		border-top: 1px solid var(--color-line);
	}

	dd {
		margin: 0;
	}

	.week {
		display: none;
	}

	/* Each folding layout has its own size of ring. */
	:global(:root[data-layout='column']) aside {
		--ring-size: 9.25rem;
		--ring-number: 2.125rem;

		gap: var(--space-4);

		.numbers {
			gap: var(--space-5);
		}

		.macros {
			gap: var(--space-3);
		}
	}

	:global(:root[data-layout='upright']) aside {
		--ring-size: 12.5rem;
		--ring-number: 2.75rem;

		.numbers {
			gap: var(--space-10);
		}

		.macros {
			gap: var(--space-5);
		}
	}

	/* The ring in the middle of the left side, and the chart at its foot. */
	:global(:root[data-layout='split']) aside {
		--ring-size: 11.5rem;
		--ring-number: 2.625rem;
		--color-behind-ring: var(--color-soft);

		flex: 1;
		gap: var(--space-4);

		.numbers {
			margin-top: auto;
			gap: var(--space-6);
		}

		.macros {
			gap: var(--space-4);
		}

		.week {
			display: block;
			margin-top: auto;
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) aside {
			flex: 1 1 17.5rem;
			order: 1;
			gap: 2.25rem;
		}

		:global(:where(:root:not([data-layout='split']))) .numbers {
			flex-direction: column;
			align-items: stretch;
			gap: var(--space-7);
		}

		:global(:where(:root:not([data-layout='split']))) .macros {
			gap: 18px;
		}

		:global(:where(:root:not([data-layout='split']))) .week {
			display: block;
		}
	}
</style>
