<!--
	A day's date and totals: calories and macros, the other nutrients, the last 7 days and the weight.

	Open on its side, a folding phone shows all of it as one panel. Anywhere else the wrappers aren't
	there as far as the layout goes, and `Day` places the parts among the meals. `order` puts the chart
	and weight after the meals on a phone.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DayData } from '#lib/server/offline/days.ts';
	import Bowl from './Bowl.svelte';
	import ChevronIcon from './ChevronIcon.svelte';
	import DayHeader from './DayHeader.svelte';
	import { dayLabel, fine } from './format.ts';
	import Icon from './Icon.svelte';
	import MacroBar, { orMore } from './MacroBar.svelte';
	import WeekChart from './WeekChart.svelte';
	import { weightText } from './weight.ts';

	interface Props {
		data: DayData;
		/** The day was never loaded, so only what's waiting on this device is known. */
		partial?: boolean;
		/** False when a saved week no longer ends today. */
		endsToday?: boolean;
		/** Where the days either side are, when it isn't Today. */
		href?: (day: string) => string;
	}

	let { data, partial = false, endsToday = true, href }: Props = $props();

	// Tapping the bowl swaps it for now. It doesn't change the setting.
	let showEaten = $derived(data.showEaten);

	const MACROS = [
		['protein', 'Protein'],
		['carbs', 'Carbs'],
		['fat', 'Fat']
	] as const;

	const OTHERS = [
		['saturatedFat', 'Saturated fat', 'g'],
		['sugar', 'Sugar', 'g'],
		['fibre', 'Fibre', 'g'],
		['salt', 'Salt', 'g'],
		['alcohol', 'Alcohol', 'g'],
		['caffeine', 'Caffeine', 'mg']
	] as const;

	/** Whether anything below has a +, or says "at least" or "at most". */
	let incomplete = $derived(
		[...Object.values(data.totals), ...data.week, data.average].some((total) => total?.incomplete)
	);

	/** Numbers and units in turn, because the units are smaller. */
	let weight = $derived(data.weight && weightText(data.weight.kg, data.weightUnit).split(' '));
</script>

<section class="summary" aria-label="Day summary">
	<div class="hero">
		<div class="date">
			<DayHeader
				day={data.day}
				today={data.today}
				previous={data.previous}
				next={data.next}
				complete={data.markedComplete}
				{href}
			/>
		</div>
		<div class="numbers">
			<div class="eaten">
				<Bowl
					eaten={data.totals.calories.value}
					incomplete={data.totals.calories.incomplete}
					target={data.targets.calories}
					bind:showEaten
				/>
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
			{#if incomplete}
				<p class="note" data-explains-plus>+ means at least. Some foods have missing values.</p>
			{/if}
			{#if !data.hasGoal && !partial}
				<p class="note">
					No targets for this day.
					<a href={resolve('/settings')}>Set your daily targets</a>
				</p>
			{/if}
		</div>
	</div>

	<details class="others">
		<summary>More nutrients <Icon name="down" size={20} /></summary>
		<dl>
			{#each OTHERS as [nutrient, label, unit] (nutrient)}
				<div>
					<dt>{label}</dt>
					<dd>
						{fine(data.totals[nutrient].value)}{#if data.totals[nutrient].incomplete}
							{@render orMore()}
						{/if}
						{unit}
					</dd>
				</div>
			{/each}
		</dl>
	</details>

	<div class="pair">
		<div class="week">
			<WeekChart days={data.week} average={data.average} {endsToday} />
		</div>

		<!-- A day that was never loaded can't say there are none. -->
		{#if data.weight || !partial}
			<a class="weight" href={resolve('/weight')}>
				<span class="label">Weight</span>
				{#if data.weight && weight}
					<span class="when">
						{data.weight.day === data.today ? 'Today' : dayLabel(data.weight.day, data.today)}, {data
							.weight.time}
					</span>
					<span class="latest">
						{#each weight as part, index (index)}
							{index ? ' ' : ''}<span class={{ unit: index % 2 }}>{part}</span>
						{/each}
					</span>
				{:else}
					<span class="add">Add your weight</span>
				{/if}
				<ChevronIcon direction="right" />
			</a>
		{/if}
	</div>
</section>

<style>
	.summary {
		display: contents;
	}

	/* The gradient runs to the edges of the page. The sheet the rest is on starts at its foot. */
	.hero {
		--hero-side: var(--page-side);
		--hero-foot: 1.125rem;

		position: relative;
		margin: calc(-1 * var(--page-pad-top)) calc(-1 * var(--page-pad-right)) 0
			calc(-1 * var(--page-pad-left));
		padding: 0 var(--hero-side) calc(var(--hero-foot) + var(--radius-panel));
		background: linear-gradient(var(--color-hero1), var(--color-hero2));
	}

	.hero::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: var(--radius-panel);
		border-radius: var(--radius-panel) var(--radius-panel) 0 0;
		background: var(--color-bg);
	}

	.eaten {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3-5);
		padding-top: 2px;
	}

	.macros {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
		width: 100%;
	}

	.note {
		margin: 0.625rem 0 0;
		font-size: var(--text-second);
		font-weight: 500;
		text-align: center;
	}

	.note a {
		display: inline-flex;
		align-items: center;
		min-height: var(--tap);
		color: inherit;
		font-weight: 700;
	}

	.others {
		position: relative;
		margin-top: calc(var(--space-1-5) - var(--radius-panel));
	}

	summary {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-1);
		min-height: var(--tap);
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
		list-style: none;
		cursor: pointer;
	}

	summary::-webkit-details-marker {
		display: none;
	}

	summary > :global(svg) {
		transition: rotate 0.15s;
	}

	.others[open] > summary > :global(svg) {
		rotate: 180deg;
	}

	@media (prefers-reduced-motion: reduce) {
		summary > :global(svg) {
			transition: none;
		}
	}

	dl {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
		margin: 0;
		padding-bottom: var(--space-3);
		font-size: var(--text-second);
	}

	dl div {
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-tile);
		background: var(--color-card);
	}

	dt {
		color: var(--color-quiet);
	}

	dd {
		margin: 0;
		font-size: var(--text-body);
		font-weight: 700;
	}

	.pair {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
		order: 2;
		gap: var(--gap-cards);
		margin-top: var(--space-3);
	}

	.week {
		display: grid;
	}

	.week:only-child {
		grid-column: 1 / -1;
	}

	.weight {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-rows: auto 1fr auto;
		align-items: center;
		min-height: 7.75rem;
		padding: var(--space-3-5) var(--space-4);
		border-radius: var(--radius-card);
		background: var(--color-card);
		box-shadow: var(--color-shadow);
		color: var(--color-text);
		text-decoration: none;
	}

	.label {
		font-size: var(--text-label);
		font-weight: 600;
	}

	.weight > :global(svg) {
		grid-area: 1 / 2;
		color: var(--color-quiet);
	}

	.latest {
		grid-area: 2 / 1 / auto / span 2;
		align-self: end;
		font-size: var(--text-title);
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.01em;
	}

	.unit {
		font-size: var(--text-body);
		font-weight: 500;
		letter-spacing: normal;
	}

	.when {
		grid-area: 3 / 1 / auto / span 2;
		color: var(--color-quiet);
	}

	.add {
		grid-area: 2 / 1 / auto / span 2;
		color: var(--color-main);
		font-weight: 600;
	}

	/* The macros are bars beside the bowl. */
	:global(:root[data-layout]) {
		.eaten {
			flex-direction: row;
			padding: 0;
		}

		.macros {
			display: flex;
			flex: 1;
			flex-direction: column;
			min-width: 0;
		}
	}

	:global(:root[data-layout='column']) {
		.hero {
			--hero-side: var(--space-3-5);
			--hero-foot: var(--space-3);

			padding-top: 0.625rem;
		}

		.eaten {
			--bowl: 10.75rem;
			--bowl-number: var(--text-figure-closed);
			--bowl-words: var(--text-second);

			gap: 1.125rem;
		}

		.macros {
			gap: 0.625rem;
		}
	}

	:global(:root[data-layout='upright']) {
		.hero {
			--hero-side: var(--space-7);
			--hero-foot: 1.375rem;
		}

		.eaten {
			gap: 2.25rem;
			padding: var(--space-1-5) 0 var(--space-1);
		}

		.macros {
			gap: 1.125rem;
		}
	}

	/* One panel, with its parts spread from the top to the foot. */
	:global(:root[data-layout='split']) {
		.summary {
			/* Holds what's only for screen readers, which would make the page itself scroll. */
			position: relative;
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-content: space-between;
			gap: var(--space-2);
			min-width: 0;
			min-height: 0;
			overflow-y: auto;
			padding: var(--space-5) 1.5rem max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
			background: linear-gradient(var(--color-hero1), var(--color-hero2));
		}

		.hero,
		.pair {
			display: contents;
		}

		.hero::after {
			content: none;
		}

		.date,
		.numbers,
		.week {
			grid-column: 1 / -1;
		}

		.eaten {
			--bowl: 13.25rem;
			--bowl-number: var(--text-figure-open);
			--bowl-words: var(--text-second);

			gap: 1.5rem;
		}

		.macros {
			gap: var(--space-3-5);
		}

		.others {
			margin-top: 0;
		}

		.others[open] {
			grid-column: 1 / -1;
		}

		summary {
			justify-content: flex-start;
			color: var(--color-text);
		}

		.week {
			order: 1;
		}

		.weight {
			display: flex;
			grid-column: 2;
			gap: var(--space-1-5);
			min-width: var(--tap);
			min-height: var(--tap);
			padding: 0;
			border-radius: 0;
			background: none;
			box-shadow: none;
			font-size: var(--text-label);
			font-weight: 600;
		}

		.weight > :global(svg),
		.add {
			color: var(--color-text);
		}

		.latest,
		.unit {
			align-self: auto;
			font-size: inherit;
			font-weight: inherit;
			letter-spacing: normal;
		}

		/* There's only room for the weight itself, so these are left to screen readers. */
		.label,
		.when {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .hero,
		:global(:where(:root:not([data-layout='split']))) .pair {
			display: contents;
		}

		:global(:where(:root:not([data-layout='split']))) .hero::after {
			content: none;
		}

		/* The food search comes after the date. */
		:global(:where(:root:not([data-layout='split']))) .date {
			order: -2;
		}

		:global(:where(:root:not([data-layout='split']))) .numbers {
			padding: var(--space-3-5) var(--space-4) var(--space-4);
			border-radius: var(--radius-card);
			background: linear-gradient(var(--color-hero1), var(--color-hero2));
		}

		:global(:where(:root:not([data-layout='split']))) .others {
			margin: var(--space-1) 0;
		}

		:global(:where(:root:not([data-layout='split']))) .week,
		:global(:where(:root:not([data-layout='split']))) .weight {
			order: 2;
		}

		/* A row. */
		:global(:where(:root:not([data-layout='split']))) .weight {
			grid-template-columns: minmax(0, 1fr) auto auto;
			grid-template-rows: auto auto;
			align-content: center;
			column-gap: var(--space-3);
			min-height: var(--height-row);
			padding: var(--space-2) var(--space-4);
		}

		:global(:where(:root:not([data-layout='split']))) .label {
			font-size: var(--text-body);
		}

		:global(:where(:root:not([data-layout='split']))) .weight > :global(svg) {
			grid-area: 1 / 3 / span 2;
		}

		:global(:where(:root:not([data-layout='split']))) .latest {
			grid-area: 1 / 2 / span 2;
			align-self: center;
			font-size: var(--text-body);
			letter-spacing: normal;
		}

		:global(:where(:root:not([data-layout='split']))) .unit {
			font-weight: inherit;
		}

		:global(:where(:root:not([data-layout='split']))) .when {
			grid-area: 2 / 1;
			font-size: var(--text-second);
		}

		:global(:where(:root:not([data-layout='split']))) .add {
			grid-area: 2 / 1;
		}
	}

	/* Beside the meals, once there's room for both. */
	@media (min-width: 1080px) {
		:global(:where(:root:not([data-layout='split']))) .date {
			grid-area: 1 / 1;
		}

		:global(:where(:root:not([data-layout='split']))) .numbers,
		:global(:where(:root:not([data-layout='split']))) .others,
		:global(:where(:root:not([data-layout='split']))) .week,
		:global(:where(:root:not([data-layout='split']))) .weight {
			grid-column: 3;
		}
	}
</style>
