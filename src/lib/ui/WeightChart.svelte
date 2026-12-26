<!-- A line through each day's weight, with the same weights as a table for screen readers. -->
<script lang="ts">
	import { dateTitle } from './format.ts';
	import { weightChart, weightText, type WeightUnit } from './weight.ts';

	interface Props {
		/** One for each day that has any, oldest first. There has to be at least one. */
		days: { day: string; kg: number }[];
		unit: WeightUnit;
		/** Decides which dates need their year. */
		today: string;
	}

	let { days, unit, today }: Props = $props();

	let chart = $derived(weightChart(days, unit));
	let line = $derived(chart.points.map(({ x, y }) => `${x} ${y}`).join('L'));
	/** Round ends on lines of no length, because a circle would stretch with the chart. */
	let dots = $derived(chart.points.map(({ x, y }) => `M${x} ${y}h0`).join(''));
	let ends = $derived(days.length > 1 ? [days[0], days.at(-1)!] : days);
</script>

<div class="chart" aria-hidden="true">
	<div class="scale">
		{#each chart.scale as label (label)}
			<span>{label}</span>
		{/each}
	</div>
	<svg viewBox="0 0 100 100" preserveAspectRatio="none">
		{#each chart.scale as label, index (label)}
			<path class="grid" d="M0 {(index / (chart.scale.length - 1)) * 100}h100" />
		{/each}
		<path class="line" d="M{line}" />
		<path class={['dots', { small: days.length > 60 }]} d={dots} />
	</svg>
	<div class={['dates', { one: ends.length === 1 }]}>
		{#each ends as { day } (day)}
			<span>{dateTitle(day, today)}</span>
		{/each}
	</div>
</div>

<div class="visually-hidden">
	<table>
		<caption>Weight by day</caption>
		<thead>
			<tr><th scope="col">Day</th><th scope="col">Weight</th></tr>
		</thead>
		<tbody>
			{#each days as { day, kg } (day)}
				<tr><th scope="row">{dateTitle(day, today)}</th><td>{weightText(kg, unit)}</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.chart {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3) var(--space-4);
		/* Room for half of the highest label, and half of the last dot. */
		padding: var(--space-2) var(--space-2) 0 0;
		color: var(--color-quiet);
		font-size: var(--text-small);
	}

	/* Its labels have no height, so that each is centred on its line. */
	.scale {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		text-align: right;
		white-space: nowrap;
	}

	.scale span {
		display: block;
		height: 0;
		line-height: 0;
	}

	svg {
		display: block;
		width: 100%;
		height: 11rem;
		overflow: visible;
	}

	path {
		fill: none;
		vector-effect: non-scaling-stroke;
	}

	.grid {
		stroke: var(--color-line);
		stroke-width: 1px;
	}

	.line {
		stroke: var(--color-accent);
		stroke-width: 2px;
		stroke-linejoin: round;
	}

	.dots {
		stroke: var(--color-accent);
		stroke-width: 9px;
		stroke-linecap: round;
	}

	.dots.small {
		stroke-width: 5px;
	}

	.dates {
		display: flex;
		grid-column: 2;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.dates span:last-child {
		text-align: right;
	}

	.dates.one {
		justify-content: center;
	}
</style>
