<!-- The last 7 days of calories. A day that's missing some has a + by its letter. -->
<script lang="ts">
	import { weekday, whole } from './format.ts';
	import { orMore } from './MacroBar.svelte';

	interface Day {
		day: string;
		/** kcal eaten, from the known values. */
		calories: number;
		incomplete: boolean;
	}

	interface Props {
		/** Seven days. */
		days: Day[];
		/** Over the days that count, which today only does once it's marked complete. Null if none do. */
		average: { calories: number; incomplete: boolean } | null;
		/** False for a saved week from an earlier day. */
		endsToday?: boolean;
	}

	let { days, average, endsToday = true }: Props = $props();

	let isToday = $derived((index: number) => endsToday && index === days.length - 1);
	let most = $derived(Math.max(...days.map((day) => day.calories), 1));

	let spoken = $derived(
		days
			.map((day, index) => {
				const name = isToday(index) ? 'Today so far' : weekday(day.day, 'long');
				return `${name} ${day.incomplete ? 'at least ' : ''}${whole(day.calories)}`;
			})
			.join(', ')
	);
</script>

<section>
	<div class="heading">
		<h2>Last 7 days</h2>
		{#if average}
			<p>
				<span class="short">Avg</span>
				<span class="long">Average</span>
				{whole(average.calories)}{#if average.incomplete}{@render orMore()}{/if}
				<span class="long">kcal</span>
			</p>
		{/if}
	</div>
	<div class="chart" role="img" aria-label="Calories, last 7 days: {spoken}">
		{#each days as day, index (day.day)}
			<div class={['day', { today: isToday(index) }]}>
				<div class="bar" style:--share={(day.calories / most).toFixed(3)}></div>
				<span class="letter">
					{weekday(day.day, 'narrow')}{#if day.incomplete}<span class="plus">+</span>{/if}
				</span>
			</div>
		{/each}
	</div>
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-width: 0;
		min-height: 7.75rem;
		padding: var(--space-3-5) var(--space-4);
		border-radius: var(--radius-card);
		background: var(--color-card);
		box-shadow: var(--color-shadow);
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		column-gap: var(--space-2);
	}

	h2 {
		font-size: var(--text-label);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
		font-weight: 600;
	}

	.long {
		display: none;
	}

	.chart {
		--tallest: 3.5rem;

		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		align-items: end;
		gap: var(--space-1-5);
		color: var(--color-quiet);
		font-size: var(--text-tiny);
		text-align: center;
	}

	.bar {
		height: calc(var(--share) * var(--tallest));
		margin-bottom: var(--space-1);
		border-radius: var(--radius-tag);
		background: var(--color-bar);
	}

	.letter {
		position: relative;
	}

	/* Beside the letter, which stays in the middle of its bar. */
	.plus {
		position: absolute;
		left: 100%;
		color: var(--color-text);
		font-weight: 700;
	}

	.today {
		color: var(--color-text);
		font-weight: 700;
	}

	.today .bar {
		background: var(--color-main);
	}

	/* On the gradient. */
	:global(:root[data-layout='split']) {
		section {
			gap: 0.625rem;
			min-height: 0;
			background: var(--color-tile);
			box-shadow: none;
		}

		p,
		.chart {
			color: var(--color-text);
		}

		.short {
			display: none;
		}

		.long {
			display: inline;
		}

		.chart {
			--tallest: 4.375rem;
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .short {
			display: none;
		}

		:global(:where(:root:not([data-layout='split']))) .long {
			display: inline;
		}

		:global(:where(:root:not([data-layout='split']))) .chart {
			--tallest: 4.375rem;
		}
	}
</style>
