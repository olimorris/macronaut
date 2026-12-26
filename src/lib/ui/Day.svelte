<!-- A day's totals, meals and entries, from the server or from the device. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { withWaiting, type ShownEntry } from '#lib/offline/waiting.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { DayData } from '#lib/server/offline/days.ts';
	import AmountPanel from './AmountPanel.svelte';
	import Button from './Button.svelte';
	import CalorieRing from './CalorieRing.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import DayHeader from './DayHeader.svelte';
	import FoodSearch from './FoodSearch.svelte';
	import { fine, whole } from './format.ts';
	import { addToLog } from './log.svelte.ts';
	import MacroBar from './MacroBar.svelte';
	import { MEAL_LABELS, mealAt, MEALS, type Meal } from './meals.ts';
	import RefusedElsewhere from './RefusedElsewhere.svelte';
	import WaitingEntry from './WaitingEntry.svelte';
	import WeekChart from './WeekChart.svelte';

	interface Props {
		data: DayData;
		/** Whose day it is, to add what they have waiting on this device. */
		account: string;
		/** Shown from the device, without the server. Only what's waiting can be changed. */
		saved?: boolean;
		/** When a saved day was loaded, in milliseconds. */
		savedAt?: number;
		/** The day was never loaded, so only what's waiting on this device is known. */
		partial?: boolean;
		/** False when a saved week no longer ends today. */
		endsToday?: boolean;
	}

	let {
		data: loaded,
		account,
		saved = false,
		savedAt,
		partial = false,
		endsToday = true
	}: Props = $props();

	// Worked out again each time the server sends the day.
	let loadedAt = $derived.by(() => savedAt ?? (loaded && Date.now()));
	let data = $derived(withWaiting(loaded, entriesOf(account), loadedAt));
	// A meal with nothing here may still have something on the server.
	let meals = $derived(data.meals.filter((meal) => !partial || meal.entries.length > 0));

	let offline = $derived(saved || connection.offline);

	type Entry = ShownEntry;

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

	/** Said beside a meal's foods, because a phone shows them without their entries. */
	function unsent(entries: Entry[]) {
		const count = (state: string) =>
			entries.filter(({ waiting }) => waiting?.state === state).length;
		const [waiting, refused] = [count('waiting'), count('refused')];
		return [
			waiting > 0 && `${waiting} waiting to send`,
			refused > 0 && `${refused} couldn't be saved`
		]
			.filter(Boolean)
			.join(', ');
	}

	const amount = (entry: Entry) =>
		entry.amount === null ? '' : `${fine(entry.amount)} ${entry.amountUnit}`;

	/** How many of a meal's entries AI added, for a phone, where the entries are folded away. */
	const byAi = (entries: Entry[]) => entries.filter((entry) => entry.addedByAi).length;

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
			account,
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

	async function copy({ meal, label, copy }: { meal: Meal; label: string; copy: string[] }) {
		copying = meal;
		await addToLog({
			action: 'copy',
			account,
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

	let firstWithEntries = $derived(data.meals.find((meal) => meal.entries.length > 0)?.meal);
</script>

{#snippet copyButton(meal: (typeof meals)[number], label: string)}
	{#if offline}
		<p class="quiet">Copying needs a connection</p>
	{:else}
		<Button variant="outlined" disabled={copying !== null} onclick={() => copy(meal)}>
			{label}
		</Button>
	{/if}
{/snippet}

<!-- The server makes a saved meal from what it has, so there has to be something there. -->
{#snippet saveButton({ meal, entries }: (typeof meals)[number])}
	{#if entries.some((entry) => !entry.waiting)}
		<div class="save">
			{#if offline}
				<p class="quiet">Saving a meal needs a connection</p>
			{:else}
				<Button variant="outlined" href="/meals/new" query={saveQuery(meal)}>Save as a meal</Button>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet line(entry: Entry)}
	<span>
		{name(entry)} <span class="quiet">{amount(entry)}</span>
		{#if entry.label}<span class="quiet label">{entry.label}</span>{/if}
	</span>
	<span>{entry.calories === null ? 'Unknown' : whole(entry.calories)} kcal</span>
{/snippet}

{#snippet addButton()}
	<Button size="large" href="/add" query="?day={data.day}{meal ? `&meal=${meal}` : ''}">
		{meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food'}
	</Button>
{/snippet}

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

<DayHeader day={data.day} previous={data.previous} next={data.next} />

<RefusedElsewhere {account} day={data.day} />

{#if partial}
	<p class="quiet">
		This day isn't saved on this device, so only what you've added here shows. You need a connection
		to see the rest.
	</p>
{/if}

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

		{#if !data.hasGoal && !partial}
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
			<WeekChart days={data.week} average={data.average} {endsToday} />
		</div>
	</aside>

	<!-- Phones list each meal's foods, and open to the entries. -->
	<div class="meals phone-only">
		{#each meals as meal (meal.meal)}
			{#if meal.entries.length === 0}
				<div class="meal blank">
					<div>
						<h2>{meal.label}</h2>
						<p class="quiet">Nothing logged yet</p>
					</div>
					{#if meal.copy.length > 0}
						{@render copyButton(meal, 'Copy yesterday')}
					{/if}
				</div>
			{:else}
				<details class="meal" open={meal.entries.some((e) => e.waiting?.state === 'refused')}>
					<summary>
						<span class="title">
							<span>{meal.label}</span>
							<span>
								{whole(meal.calories.value)}{meal.calories.incomplete ? ', incomplete' : ''}
							</span>
						</span>
						<span class="quiet">{meal.entries.map(name).join(', ')}</span>
						{#if byAi(meal.entries) > 0}
							<span class="quiet">{byAi(meal.entries)} added by AI</span>
						{/if}
						{#if unsent(meal.entries)}
							<span class="unsent">{unsent(meal.entries)}</span>
						{/if}
					</summary>
					<ul>
						{#each meal.entries as entry (entry.id)}
							<li>
								{#if entry.waiting}
									<div class="line">{@render line(entry)}</div>
									<WaitingEntry entry={entry.waiting} />
								{:else}
									<a class="line" href={resolve('/today/entry/[id]', { id: entry.id })}>
										{@render line(entry)}
									</a>
								{/if}
							</li>
						{/each}
					</ul>
					{@render saveButton(meal)}
				</details>
			{/if}
		{/each}
	</div>

	<div class="tables wide-only">
		<div class="finder">
			{#if offline}
				<p class="quiet">Searching for food needs a connection.</p>
			{/if}
			<!-- Kept if the connection drops, with whatever was typed. -->
			{#if saved}
				<div>{@render addButton()}</div>
			{:else}
				<FoodSearch
					bind:query
					onpick={(food) => (picked = food)}
					instead={picked && meal ? amountPanel : undefined}
				>
					{#snippet beside()}
						{@render addButton()}
					{/snippet}
				</FoodSearch>
			{/if}
		</div>

		{#each meals as meal (meal.meal)}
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
							{@render copyButton(meal, `Copy yesterday's ${meal.label.toLowerCase()}`)}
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
										{#if entry.waiting}
											<span class="name">{name(entry)}</span>
										{:else}
											<a href={resolve('/today/entry/[id]', { id: entry.id })}>{name(entry)}</a>
										{/if}
										{#if entry.label}<span class="label">{entry.label}</span>{/if}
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
								{#if entry.waiting}
									<tr class="under">
										<td colspan={COLUMNS.length}><WaitingEntry entry={entry.waiting} /></td>
									</tr>
								{/if}
							{/each}
						</tbody>
					</table>
					{@render saveButton(meal)}
				{/if}
			</section>
		{/each}
	</div>
</div>

<style>
	h2 {
		font-family: var(--font-display);
		font-weight: 600;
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

	.label {
		display: block;
		font-size: var(--text-small);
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

	li {
		border-top: 1px solid var(--color-line);
	}

	.unsent {
		font-size: var(--text-small);
		font-weight: 600;
	}

	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap);
		padding: var(--space-1) 0;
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

	.under td {
		padding: 0;
		border-top: 0;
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

	.name,
	tbody a {
		color: var(--color-text);
		text-decoration: none;
	}

	tbody a:hover {
		text-decoration: underline;
	}

	@media (min-width: 768px) {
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
