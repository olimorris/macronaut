<script lang="ts">
	import { weekday, whole } from './format.ts';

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

	/** The height of the tallest bar, in pixels. */
	const HEIGHT = 115;

	let isToday = $derived((index: number) => endsToday && index === days.length - 1);
	let most = $derived(Math.max(...days.map((day) => day.calories), 1));
	let someIncomplete = $derived(days.some((day) => day.incomplete));

	let spoken = $derived(
		days
			.map((day, index) => {
				const name = isToday(index) ? 'Today so far' : weekday(day.day, 'long');
				return `${name} ${whole(day.calories)}${day.incomplete ? ', incomplete' : ''}`;
			})
			.join('; ')
	);
</script>

<section>
	<div class="heading">
		<h2>Last 7 days</h2>
		{#if average}
			<span class="quiet">
				Average {whole(average.calories)} kcal{average.incomplete ? ', incomplete' : ''}
			</span>
		{/if}
	</div>
	<div class="chart quiet" role="img" aria-label="Daily kcal. {spoken}">
		{#each days as day, index (day.day)}
			<div class={['day', { today: isToday(index) }]}>
				<div
					class={['bar', { incomplete: day.incomplete }]}
					style:height="{Math.round((day.calories / most) * HEIGHT)}px"
				></div>
				{weekday(day.day, 'narrow')}
			</div>
		{/each}
	</div>
	{#if someIncomplete}
		<p class="quiet">Striped days are incomplete.</p>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h2 {
		font-family: var(--font-display);
		font-weight: 600;
		font-size: var(--text-logo);
	}

	.quiet {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	.chart {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		align-items: end;
		gap: 10px;
		text-align: center;
	}

	.day {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.bar {
		border-radius: 6px;
		/* Mixed from two tokens, so it follows the theme. */
		background-color: color-mix(in srgb, var(--color-quiet) 35%, var(--color-line));
	}

	.today {
		color: var(--color-text);
		font-weight: 600;
	}

	.today .bar {
		background-color: var(--color-accent);
	}

	.bar.incomplete {
		/* An unknown day can add up to nothing, and still has to be seen. */
		min-height: 6px;
		background-image: repeating-linear-gradient(45deg, transparent 0 4px, var(--color-bg) 4px 7px);
	}
</style>
