<!-- A day's totals, meals and entries, from the server or from the device. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { withWaiting, type ShownEntry } from '#lib/offline/waiting.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { FoundFood } from '#lib/server/log/often.ts';
	import type { DayData } from '#lib/server/offline/days.ts';
	import AddMealPicker from './AddMealPicker.svelte';
	import AmountPanel from './AmountPanel.svelte';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import DayAlerts from './DayAlerts.svelte';
	import DaySummary from './DaySummary.svelte';
	import { createDrag } from './drag.svelte.ts';
	import { withMoves } from './drag-moves.ts';
	import { folding } from './folding.svelte.ts';
	import { foodName } from './food-name.ts';
	import FoodSearch from './FoodSearch.svelte';
	import { fine, whole } from './format.ts';
	import { addToLog, moveEntry, moves } from './log.svelte.ts';
	import MarkComplete from './MarkComplete.svelte';
	import { MEAL_LABELS, mealAt, type Meal } from './meals.ts';
	import RefusedElsewhere from './RefusedElsewhere.svelte';
	import WaitingEntry from './WaitingEntry.svelte';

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
		/** The day's entry IDs in the order they were added, if the server sent them. */
		order?: string[];
	}

	let {
		data: loaded,
		account,
		saved = false,
		savedAt,
		partial = false,
		endsToday = true,
		order = []
	}: Props = $props();

	// Worked out again each time the server sends the day.
	let loadedAt = $derived.by(() => savedAt ?? (loaded && Date.now()));
	let data = $derived(
		withMoves(withWaiting(loaded, entriesOf(account), loadedAt), moves, loadedAt, order)
	);
	// A meal with nothing here may still have something on the server.
	let meals = $derived(data.meals.filter((meal) => !partial || meal.entries.length > 0));

	let offline = $derived(saved || connection.offline);

	type Entry = ShownEntry;

	let folded = $derived(folding());

	const COLUMNS = ['Food', 'Amount', 'kcal', 'Protein', 'Carbs', 'Fat'];

	const name = (entry: Entry) => entry.name ?? 'Typed-in calories';

	const drag = createDrag((food, to) => {
		// The connection can drop while something's held.
		if (offline) return;
		void moveEntry({ account, day: data.day, ...food, to });
	});

	/** Lets a sent entry be dragged to another meal. */
	const draggable = (entry: Entry, meal: Meal) =>
		entry.waiting || offline
			? undefined
			: drag.food({
					id: entry.id,
					what: entry.name ?? 'typed-in calories',
					from: meal
				});

	const movingClass = (entry: Entry) => ({ moving: drag.current?.id === entry.id });
	const landingClass = (meal: Meal) => ({ landing: drag.current?.over === meal });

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
	let picked = $state.raw<FoundFood | null>(null);
	/** The meal whose copy is waiting for the server. */
	let copying = $state<Meal | null>(null);

	// A new search puts the panel away, so the matches can be seen.
	$effect(() => {
		if (typeof query === 'string') picked = null;
	});

	onMount(() => {
		meal = mealAt(new Date());
	});

	/** `food` is the one that was picked, with any newer values from refreshing it. */
	async function addPicked(amount: number, food: FoodResult) {
		const added = await addToLog({
			action: 'add',
			account,
			day: data.day,
			meal: meal!,
			what: foodName(food),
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
		{name(entry)}{#if folded && amount(entry)},{/if} <span class="quiet">{amount(entry)}</span>
		{#if entry.label}<span class="quiet label">{entry.label}</span>{/if}
	</span>
	<span>
		{entry.calories === null ? 'Unknown' : whole(entry.calories)}
		<span class={{ 'visually-hidden': folded }}>kcal</span>
	</span>
{/snippet}

{#snippet amountPanel()}
	<Card>
		<div class="picked-controls">
			<AddMealPicker bind:meal />
			<Button variant="round" label="Close" onclick={() => (picked = null)}>
				<CloseIcon />
			</Button>
		</div>
		{#key `${picked!.source}-${picked!.id}`}
			<AmountPanel food={picked!} last={picked!.last} meal={meal!} onadd={addPicked} />
		{/key}
	</Card>
{/snippet}

<!--
	`meals` is one side of a folding phone opened on its side, and scrolls by itself there. Elsewhere
	its parts are placed among those of the summary.
-->
<div class="split today" {@attach drag.surface}>
	<DaySummary {data} {partial} {endsToday} />

	<div class="meals">
		<div class="finder wide-only">
			{#if offline}
				<p class="quiet">Searching for food needs a connection.</p>
			{/if}
			<!-- Kept if the connection drops, with whatever was typed. -->
			{#if !saved}
				<FoodSearch
					bind:query
					onpick={(food) => (picked = food)}
					instead={picked && meal ? amountPanel : undefined}
				/>
			{/if}
		</div>

		<div class="food">
			<DayAlerts {account} day={data.day} {offline} />
			<RefusedElsewhere {account} day={data.day} />

			{#if partial}
				<p class="quiet">
					This day isn't saved on this device, so only what you've added here shows. You need a
					connection to see the rest.
				</p>
			{/if}

			<!-- Phones list each meal's foods, and open to the entries. -->
			<div class="phone-only">
				{#each meals as meal (meal.meal)}
					{#if meal.entries.length === 0}
						<div class={['meal blank', landingClass(meal.meal)]} data-meal={meal.meal}>
							<div>
								<h2>{meal.label}</h2>
								<p class="quiet">Nothing logged yet</p>
							</div>
							{#if meal.copy.length > 0}
								{@render copyButton(meal, 'Copy yesterday')}
							{/if}
						</div>
					{:else}
						<!-- A folding layout lists the foods without a tap, so there's nothing to open or shut. -->
						<details
							class={['meal', landingClass(meal.meal)]}
							data-meal={meal.meal}
							open={folded || meal.entries.some((e) => e.waiting?.state === 'refused')}
						>
							<summary
								tabindex={folded ? -1 : undefined}
								onclick={(event) => folded && event.preventDefault()}
							>
								<span class="title">
									<span>{meal.label}</span>
									<span>
										{whole(meal.calories.value)}{meal.calories.incomplete ? ', incomplete' : ''}
									</span>
								</span>
								{#if !folded}
									<span class="quiet">{meal.entries.map(name).join(', ')}</span>
								{/if}
								<!-- Each food says so itself when they're listed. -->
								{#if !folded && byAi(meal.entries) > 0}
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
											<a
												class={['line', movingClass(entry)]}
												href={resolve('/today/entry/[id]', { id: entry.id })}
												{@attach draggable(entry, meal.meal)}
											>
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
				{#each meals as meal (meal.meal)}
					<section class={landingClass(meal.meal)} data-meal={meal.meal}>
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
										<tr class={movingClass(entry)} {@attach draggable(entry, meal.meal)}>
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

		{#if !partial}
			<div class="finish"><MarkComplete {data} {account} {offline} /></div>
		{/if}
	</div>
</div>

{#if drag.current}
	<!-- What's being dragged, and where to. Above the finger, or beside the mouse. -->
	<div
		class={['carried', { touch: drag.current.touch }]}
		style:left="{drag.current.x}px"
		style:top="{drag.current.y}px"
		aria-hidden="true"
		data-carrying
	>
		{drag.current.what}
		{#if drag.current.over}<strong>to {MEAL_LABELS[drag.current.over].toLowerCase()}</strong>{/if}
	</div>
{/if}

<style>
	h2 {
		font-weight: 700;
	}

	.today {
		display: flex;
		flex-direction: column;
	}

	.meals {
		display: contents;
	}

	.food {
		display: flex;
		flex-direction: column;
		order: 1;
		gap: var(--gap-cards);
		min-width: 0;
	}

	.finish {
		order: 3;
		margin-top: var(--space-3-5);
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

	.meal {
		display: flex;
		flex-direction: column;
		gap: 5px;
		padding: var(--space-4) 0;
		border-top: 1px solid var(--color-line);
	}

	/* More nutrients is right above it. */
	.meal:first-child {
		border-top: 0;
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

	.finder {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.picked-controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) var(--space-1) 0;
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

	/* Holding or dragging a food mustn't select its text, or open the browser's own preview. */
	.today :global([data-draggable]) {
		-webkit-touch-callout: none;
		-webkit-user-select: none;
		user-select: none;
	}

	tr:global([data-draggable]) {
		cursor: grab;
	}

	.moving {
		background: var(--color-tint);
		outline: 2px dashed var(--color-accent);
		outline-offset: -2px;
		opacity: 0.6;
	}

	/* Where it would land. Drawn outside the meal, so that nothing shifts. */
	.landing {
		border-radius: var(--radius-small);
		background: var(--color-tint);
		box-shadow: 0 0 0 var(--space-2) var(--color-tint);
		outline: 2px solid var(--color-accent);
		outline-offset: var(--space-2);
	}

	.carried {
		position: fixed;
		z-index: 3;
		width: max-content;
		max-width: min(18rem, 70vw);
		padding: var(--space-2) var(--space-3);
		border-radius: var(--radius-small);
		background: var(--color-text);
		color: var(--color-bg);
		font-size: var(--text-base);
		overflow-wrap: anywhere;
		pointer-events: none;
		translate: var(--space-3) var(--space-3);
	}

	.carried.touch {
		translate: -50% calc(-100% - var(--space-10));
	}

	:global(:root[data-layout]) {
		.meal {
			padding: 0.625rem 0;
		}

		.meal summary {
			cursor: default;
		}

		.meal .title {
			margin-bottom: 0.125rem;
		}

		ul {
			margin: 0;
		}

		li {
			border-top: 0;
		}

		.line {
			align-items: baseline;
			min-height: 1.5rem;
			padding: 0;
			color: var(--color-quiet);
		}

		.line .quiet {
			font-size: inherit;
		}

		.line .label {
			font-size: var(--text-small);
		}

		/* Kept, though the mockups leave it out, and quiet so as not to crowd the list. */
		.save :global(.button) {
			margin-block: -0.5rem -0.625rem;
			border-color: transparent;
			/* It overlaps the line above, so it mustn't cover it. */
			background: transparent;
			color: var(--color-accent);
		}

		.save {
			padding-top: 0;
		}

		.blank h2 {
			font-size: var(--text-medium);
		}

		.blank .quiet {
			font-size: var(--text-small);
		}
	}

	/* The day on the left and the meals on the right. */
	:global(:root[data-layout='split']) .meals {
		/* Holds what's only for screen readers, which would make the page itself scroll. */
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow-y: auto;
		padding: var(--space-4) var(--space-3-5)
			max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
	}

	/* The gradient carries on behind the clock. */
	@media (max-width: 767.98px) {
		:global(body:has(.today)::before) {
			background: var(--color-hero1);
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .today {
			gap: var(--gap-cards);
		}

		:global(:where(:root:not([data-layout='split']))) .finder {
			order: -1;
		}

		:global(:where(:root:not([data-layout='split']))) .finish {
			margin-top: 0;
		}
	}

	/* The summary beside the meals, once there's room for both. */
	@media (min-width: 1080px) {
		:global(:where(:root:not([data-layout='split']))) .today {
			display: grid;
			/* The date is as wide as it needs, and the search has the rest of the top. */
			grid-template-columns: auto minmax(0, 1fr) 20rem;
			/* The last takes up what the meals have over the summary's height. */
			grid-template-rows: repeat(6, auto) 1fr;
			column-gap: var(--space-5);
		}

		:global(:where(:root:not([data-layout='split']))) .finder {
			grid-area: 1 / 2 / auto / span 2;
			margin: 0 0 var(--space-1) var(--space-1);
		}

		:global(:where(:root:not([data-layout='split']))) .food {
			grid-area: 2 / 1 / -1 / span 2;
		}

		:global(:where(:root:not([data-layout='split']))) .finish {
			grid-column: 3;
		}
	}
</style>
