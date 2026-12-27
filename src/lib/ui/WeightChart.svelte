<!-- A line through each day's weight, with the same weights as a table for screen readers. -->
<script lang="ts">
	import { dateTitle } from './format.ts';
	import { shortDate, weightChart, weightWithDecimal, type WeightUnit } from './weight.ts';

	interface Props {
		/** One for each day that has any, oldest first. There has to be at least one. */
		days: { day: string; kg: number }[];
		unit: WeightUnit;
		/** Decides which dates need their year. */
		today: string;
	}

	let { days, unit, today }: Props = $props();

	/** With more days than this, a ring on each would hide the line. */
	const RINGS = 40;

	let chart = $derived(weightChart(days, unit));
	let line = $derived(chart.points.map(({ x, y }) => `${x} ${y}`).join('L'));
	/** Round ends on lines of no length, because a circle would stretch with the chart. */
	const dot = ({ x, y }: { x: number; y: number }) => `M${x} ${y}h0`;
	let rings = $derived(days.length > RINGS ? '' : chart.points.slice(0, -1).map(dot).join(''));

	const label = (day: string) => (day === today ? 'Today' : shortDate(day, today));
</script>

<div class="chart" aria-hidden="true">
	<div class="scale">
		{#each chart.scale as text (text)}
			<span>{text}</span>
		{/each}
	</div>
	<div class="plot">
		{#each chart.scale as text, index (text)}
			<div class="grid" style:top="{(index / (chart.scale.length - 1)) * 100}%"></div>
		{/each}
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			<path class="line" d="M{line}" />
			<path class="ring" d={rings} />
			<path class="hole" d={rings} />
			<path class="last" d={dot(chart.points.at(-1)!)} />
		</svg>
	</div>
	<div class={['dates', { one: days.length === 1 }]}>
		<span>{label(days[0].day)}</span>
		{#if chart.middle}
			<span class="middle" style:left="{chart.middle.x}%">{label(chart.middle.day)}</span>
		{/if}
		{#if days.length > 1}<span>{label(days.at(-1)!.day)}</span>{/if}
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
				<tr><th scope="row">{dateTitle(day, today)}</th><td>{weightWithDecimal(kg, unit)}</td></tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.chart {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: var(--space-3-5) var(--space-1-5);
		min-width: 0;
		/* The first is room for half of the highest label. */
		padding: 10px 6px 3px 0;
		color: var(--color-quiet);
		font-size: var(--text-tiny);
		line-height: 1;
	}

	/* Its labels have no height, so that each is centred on its line. */
	.scale {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-width: 2.375rem;
		text-align: right;
		white-space: nowrap;
	}

	.scale span {
		display: block;
		height: 0;
		line-height: 0;
	}

	/* The lines across reach a little past the first and last weights. */
	.plot {
		position: relative;
		height: 8.5rem;
		padding: 0 10px 0 8px;
	}

	.grid {
		position: absolute;
		inset: 0 0 auto;
		border-top: 1px solid var(--color-line);
	}

	svg {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--color-main);
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.line {
		stroke-width: 3px;
	}

	.ring {
		stroke-width: 10.5px;
	}

	.hole {
		stroke: var(--color-card);
		stroke-width: 5.5px;
	}

	.last {
		stroke-width: 14.5px;
	}

	.dates {
		position: relative;
		display: flex;
		grid-column: 2;
		justify-content: space-between;
		margin: 0 10px 0 8px;
		white-space: nowrap;
	}

	/* The ends line up with the lines across. */
	.dates:not(.one) span:first-child {
		margin-left: -6px;
	}

	.dates:not(.one) span:last-child {
		margin-right: -10px;
	}

	.middle {
		position: absolute;
		translate: -50%;
	}

	.dates.one {
		justify-content: center;
	}
</style>
