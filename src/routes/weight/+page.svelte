<script lang="ts">
	import { resolve } from '$app/paths';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import { dateTitle } from '#lib/ui/format.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import { weightText } from '#lib/ui/weight.ts';
	import WeightChart from '#lib/ui/WeightChart.svelte';
	import AddWeight from './AddWeight.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>Weight - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<PageHeader title="Weight" />

<AddWeight
	unit={data.unit}
	now={data.now}
	problems={form && 'problems' in form ? form.problems : undefined}
	saved={Boolean(form && 'saved' in form)}
/>

{#if data.weights.length === 0}
	<p>No weights yet. Save one and it shows here, with a chart over time.</p>
{:else}
	<section>
		<h2>Over time</h2>
		<WeightChart days={data.chart} unit={data.unit} today={data.now.day} />
	</section>

	<section>
		<h2>History</h2>
		<ul>
			{#each data.weights as { id, kg, day, time } (id)}
				<li>
					<a href={resolve('/weight/[id]', { id })}>
						<span class="weight">{weightText(kg, data.unit)}</span>
						<span class="when">{dateTitle(day, data.now.day)} at {time}</span>
						<ChevronIcon direction="right" />
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<Notice />

<style>
	section {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		max-width: 40rem;
	}

	h2 {
		font-size: var(--text-large);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		border-top: 1px solid var(--color-line);
	}

	li:first-child {
		border-top: 0;
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 3.25rem;
		color: var(--color-text);
		text-decoration: none;
	}

	a > :global(svg) {
		flex: none;
		color: var(--color-quiet);
	}

	.weight {
		flex: none;
		font-size: var(--text-large);
		font-weight: 600;
	}

	.when {
		flex: 1;
		color: var(--color-quiet);
		font-size: var(--text-base);
		text-align: right;
	}
</style>
