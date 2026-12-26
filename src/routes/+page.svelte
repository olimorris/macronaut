<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import Button from '#lib/ui/Button.svelte';
	import CalorieRing from '#lib/ui/CalorieRing.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import { dayTitle, fine, whole } from '#lib/ui/format.ts';
	import { addToLog } from '#lib/ui/log.svelte.ts';
	import MacroBar from '#lib/ui/MacroBar.svelte';
	import { MEAL_LABELS, mealAt, MEALS, type Meal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import { settingsLink } from '#lib/ui/navigation.ts';
	import SettingsIcon from '#lib/ui/SettingsIcon.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import WeekChart from '#lib/ui/WeekChart.svelte';

	let { data } = $props();

	type Entry = (typeof data.meals)[number]['entries'][number];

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

	const COLUMNS = ['Food', 'Amount', 'kcal', 'Protein', 'Carbs', 'Fat'];

	const name = (entry: Entry) => entry.name ?? 'Typed-in calories';
	const amount = (entry: Entry) =>
		entry.amount === null ? '' : `${fine(entry.amount)} ${entry.amountUnit}`;

	// The wide screen's search bar. The meal is the device's to pick, so it waits for the browser.
	let meal = $state<Meal | null>(null);
	let query = $state('');
	let picked = $state<FoodResult | null>(null);
	/** The meal whose copy is waiting for the server. */
	let copying = $state<Meal | null>(null);

	// A new search puts the panel away, so the matches can be seen.
	$effect(() => {
		if (typeof query === 'string') picked = null;
	});

	onMount(() => {
		meal = mealAt(new Date());
	});

	async function addPicked(amount: number) {
		const food = picked!;
		const added = await addToLog({
			action: 'add',
			day: data.day,
			meal: meal!,
			what: food.name,
			fields: [
				['source', food.source],
				['foodId', String(food.id)],
				['amount', String(amount)]
			]
		});
		if (added) {
			picked = null;
			query = '';
		}
	}

	async function copy({ meal, label, copy }: (typeof data.meals)[number]) {
		copying = meal;
		await addToLog({
			action: 'copy',
			day: data.day,
			meal,
			what: `yesterday's ${label.toLowerCase()}`,
			fields: copy.map((id) => ['from', id]),
			count: copy.length
		});
		copying = null;
	}

	/** Opens the saved meal editor, filled with what's logged at this meal. */
	const saveQuery = (meal: Meal) => `?day=${data.day}&meal=${meal}&from=today`;

	let dayHref = $derived((day: string) => `${resolve('/')}?day=${day}`);
	let firstWithEntries = $derived(data.meals.find((meal) => meal.entries.length > 0)?.meal);
</script>

<svelte:head>
	<title>Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

{#snippet amountPanel()}
	<div class="picked">
		<div class="picked-controls">
			<select aria-label="Meal" bind:value={meal}>
				{#each MEALS as option (option)}
					<option value={option}>{MEAL_LABELS[option]}</option>
				{/each}
			</select>
			<Button variant="round" label="Close" onclick={() => (picked = null)}>
				<CloseIcon />
			</Button>
		</div>
		{#key `${picked!.source}-${picked!.id}`}
			<AmountPanel food={picked!} meal={meal!} onadd={addPicked} />
		{/key}
	</div>
{/snippet}

<!-- The links below are all built with `resolve`, then given their query. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -->
<header>
	<a class="step previous" href={dayHref(data.previous)} aria-label="Previous day">
		<ChevronIcon direction="left" />
	</a>
	<h1>
		<span class="phone-only">{dayTitle(data.day, 'short')}</span>
		<span class="wide-only">{dayTitle(data.day, 'long')}</span>
	</h1>
	<a class="step next" href={dayHref(data.next)} aria-label="Next day">
		<ChevronIcon direction="right" />
	</a>
	<a
		class="step phone-only"
		href={resolve(settingsLink.href as '/')}
		aria-label={settingsLink.label}
	>
		<SettingsIcon />
	</a>
</header>

<div class="day">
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

		{#if !data.hasGoal}
			<p class="quiet">
				No targets for this day. <a href={resolve('/settings')}>Set your daily targets</a>
			</p>
		{/if}

		<details class="others">
			<summary>Saturated fat, sugar, fibre and salt</summary>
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
			</dl>
		</details>

		<div class="wide-only">
			<WeekChart days={data.week} average={data.average} />
		</div>
	</aside>

	<!-- Phones list each meal's foods, and open to the entries. -->
	<div class="meals phone-only">
		{#each data.meals as meal (meal.meal)}
			{#if meal.entries.length === 0}
				<div class="meal blank">
					<div>
						<h2>{meal.label}</h2>
						<p class="quiet">Nothing logged yet</p>
					</div>
					{#if meal.copy.length > 0}
						<Button variant="outlined" disabled={copying !== null} onclick={() => copy(meal)}>
							Copy yesterday
						</Button>
					{/if}
				</div>
			{:else}
				<details class="meal">
					<summary>
						<span class="title">
							<span>{meal.label}</span>
							<span>
								{whole(meal.calories.value)}{meal.calories.incomplete ? ', incomplete' : ''}
							</span>
						</span>
						<span class="quiet">{meal.entries.map(name).join(', ')}</span>
					</summary>
					<ul>
						{#each meal.entries as entry (entry.id)}
							<li>
								<a href={resolve('/today/entry/[id]', { id: entry.id })}>
									<span>{name(entry)} <span class="quiet">{amount(entry)}</span></span>
									<span>
										{entry.calories === null ? 'Unknown' : whole(entry.calories)} kcal
									</span>
								</a>
							</li>
						{/each}
					</ul>
					<div class="save">
						<Button variant="outlined" href="/meals/new" query={saveQuery(meal.meal)}>
							Save as a meal
						</Button>
					</div>
				</details>
			{/if}
		{/each}
	</div>

	<div class="tables wide-only">
		<div class="finder">
			<FoodSearch
				bind:query
				onpick={(food) => (picked = food)}
				instead={picked && meal ? amountPanel : undefined}
			>
				{#snippet beside()}
					<Button size="large" href="/add" query="?day={data.day}{meal ? `&meal=${meal}` : ''}">
						{meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food'}
					</Button>
				{/snippet}
			</FoodSearch>
		</div>

		{#each data.meals as meal (meal.meal)}
			<section>
				<div class="title">
					<h2>{meal.label}</h2>
					{#if meal.entries.length > 0}
						<span class="quiet">
							{whole(meal.calories.value)} kcal{meal.calories.incomplete ? ', incomplete' : ''}
						</span>
					{/if}
				</div>
				{#if meal.entries.length === 0}
					<div class="empty">
						<p class="quiet">Nothing logged yet</p>
						{#if meal.copy.length > 0}
							<Button variant="outlined" disabled={copying !== null} onclick={() => copy(meal)}>
								Copy yesterday's {meal.label.toLowerCase()}
							</Button>
						{/if}
					</div>
				{:else}
					<table>
						<thead class={{ 'visually-hidden': meal.meal !== firstWithEntries }}>
							<tr>
								{#each COLUMNS as column (column)}
									<th scope="col">{column}</th>
								{/each}
							</tr>
						</thead>
						<tbody>
							{#each meal.entries as entry (entry.id)}
								<tr>
									<th scope="row">
										<a href={resolve('/today/entry/[id]', { id: entry.id })}>{name(entry)}</a>
									</th>
									<td>{amount(entry)}</td>
									{#each [entry.calories, entry.protein, entry.carbs, entry.fat] as value, column (column)}
										<td>
											{#if value === null}
												<span aria-hidden="true">–</span>
												<span class="visually-hidden">Unknown</span>
											{:else}
												{whole(value)}
											{/if}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
					</table>
					<div class="save">
						<Button variant="outlined" href="/meals/new" query={saveQuery(meal.meal)}>
							Save as a meal
						</Button>
					</div>
				{/if}
			</section>
		{/each}
	</div>
</div>

<Notice day={data.day} />

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	h1,
	h2 {
		font-family: var(--font-display);
		font-weight: 600;
	}

	h1 {
		font-size: 1.375rem;
		letter-spacing: -0.01em;
		text-align: center;
	}

	.step {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}

	.day {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}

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
		font-weight: 400;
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

	.meal {
		display: flex;
		flex-direction: column;
		gap: 5px;
		padding: var(--space-4) 0;
		border-top: 1px solid var(--color-line);
	}

	details.meal {
		display: block;
	}

	.meal summary {
		display: flex;
		flex-direction: column;
		gap: 5px;
		list-style: none;
		cursor: pointer;
	}

	.meal summary::-webkit-details-marker {
		display: none;
	}

	.meal h2,
	.meal .title {
		font-family: var(--font-body);
		font-size: var(--text-large);
		font-weight: 600;
	}

	.title {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-3);
	}

	ul {
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	li a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap);
		border-top: 1px solid var(--color-line);
		color: var(--color-text);
		text-decoration: none;
	}

	.save {
		display: flex;
		justify-content: flex-end;
		padding-top: var(--space-3);
	}

	.tables {
		display: flex;
		flex-direction: column;
		gap: var(--space-7);
		min-width: 0;
	}

	.tables section {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.tables h2 {
		font-size: var(--text-logo);
	}

	.blank {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.blank > div {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.finder,
	.picked {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.picked {
		padding: var(--space-5);
		border: 1px solid var(--color-line);
		border-radius: var(--radius-large);
	}

	.picked-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	select {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--color-line);
		border-radius: var(--radius-small);
		background: var(--color-bg);
		color: var(--color-text);
		font: inherit;
	}

	.empty {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: 4.25rem;
		padding: var(--space-3) var(--space-3) var(--space-3) 18px;
		border-radius: var(--radius-medium);
		background: var(--color-soft);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		font-size: var(--text-base);
	}

	th,
	td {
		padding: 11px 0;
		border-top: 1px solid var(--color-line);
		color: var(--color-quiet);
		font-weight: 400;
		text-align: right;
		overflow-wrap: anywhere;
	}

	thead th {
		padding: 0 0 var(--space-2);
		border-top: 0;
		font-size: var(--text-small);
	}

	/* Set on every row, because a hidden heading row doesn't size the columns. */
	tr > :first-child {
		width: 42%;
		text-align: left;
	}

	tr > :nth-child(2) {
		width: 16%;
	}

	tr > :nth-child(3) {
		width: 12%;
	}

	th:first-child {
		text-align: left;
	}

	td:nth-child(3) {
		color: var(--color-text);
		font-weight: 600;
	}

	tbody a {
		color: var(--color-text);
		text-decoration: none;
	}

	tbody a:hover {
		text-decoration: underline;
	}

	@media (min-width: 768px) {
		header {
			justify-content: flex-start;
		}

		h1 {
			order: -1;
			margin-right: auto;
			font-size: var(--text-title-wide);
			letter-spacing: -0.02em;
			text-align: left;
		}

		.step {
			border: 1px solid var(--color-line);
			border-radius: var(--radius-small);
			background: var(--color-bg);
		}

		.day {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: flex-start;
			gap: 3rem;
		}

		.tables {
			flex: 2 1 30rem;
		}

		aside {
			flex: 1 1 17.5rem;
			order: 1;
			gap: 2.25rem;
		}

		.numbers {
			flex-direction: column;
			align-items: stretch;
			gap: var(--space-7);
		}

		.macros {
			gap: 18px;
		}
	}
</style>
