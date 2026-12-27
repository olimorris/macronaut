<!-- A day's totals, meals and entries, from the server or from the device. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { withWaiting, without, type ShownDay, type ShownEntry } from '#lib/offline/waiting.ts';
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
	import { rememberOrder } from './day-order.ts';
	import { CARRIED_WIDTH, createDrag } from './drag.svelte.ts';
	import { withMoves } from './drag-moves.ts';
	import { readFolded } from './folded-meals.svelte.ts';
	import { foodName } from './food-name.ts';
	import FoodSearch from './FoodSearch.svelte';
	import FoodTags from './FoodTags.svelte';
	import { whole } from './format.ts';
	import Icon from './Icon.svelte';
	import {
		addToLog,
		canMove,
		deleteEntry,
		deletions,
		moveEntry,
		moves,
		notice,
		sayCantMove
	} from './log.svelte.ts';
	import MarkComplete from './MarkComplete.svelte';
	import MealCard from './MealCard.svelte';
	import { mealAt, type Meal } from './meals.ts';
	import { quantity } from './portion.ts';
	import RefusedElsewhere from './RefusedElsewhere.svelte';
	import { createSwipe } from './swipe.svelte.ts';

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
	let data = $derived(
		without(
			withMoves(withWaiting(loaded, entriesOf(account), loadedAt), moves, loadedAt),
			deletions
				.filter(({ settledAt }) => settledAt === undefined || settledAt > loadedAt)
				.map(({ id }) => id)
		)
	);

	$effect(() => rememberOrder(data.meals));

	let offline = $derived(saved || connection.offline);

	const drag = createDrag({
		canMove: ({ id }) => {
			// It's being held now, so it isn't being swiped any more.
			swipe.close();
			return canMove(account, id);
		},
		onrefuse: sayCantMove,
		ondrop: (food, to) => {
			const from = data.meals.find((meal) => meal.meal === food.from);
			const order = from?.entries.map(({ id }) => id);
			void moveEntry({ account, day: data.day, ...food, to, order });
		}
	});

	const what = ({ name }: ShownEntry) => name ?? 'typed-in calories';

	function remove(id: string) {
		const entry = data.meals.flatMap((meal) => meal.entries).find((entry) => entry.id === id);
		if (entry) void deleteEntry({ account, day: data.day, id, what: what(entry) });
	}

	const swipe = createSwipe({ ondelete: remove });

	const draggable = (meal: Meal) => (entry: ShownEntry, swipes?: boolean) =>
		drag.food({ id: entry.id, what: what(entry), from: meal }, swipes ? swipe.follow : undefined);

	// Opening this page again, once the connection is back, would take away the undo of these.
	$effect(() => {
		if (!saved || !(notice.added?.move || notice.added?.putBack)) return;
		connection.busy = true;
		return () => (connection.busy = false);
	});

	/** What's being dragged, to draw it under the pointer. */
	let carried = $derived(
		data.meals.flatMap((meal) => meal.entries).find(({ id }) => id === drag.current?.id)
	);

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
		readFolded();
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

	async function copy({ meal, label, copy }: ShownDay['meals'][number]) {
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
</script>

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
<div class="split today" {@attach drag.surface} {@attach swipe.surface}>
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

			{#each data.meals as meal (meal.meal)}
				<MealCard
					{meal}
					day={data.day}
					{offline}
					moving={drag.current?.id}
					landing={drag.current?.over === meal.meal}
					draggable={draggable(meal.meal)}
					{swipe}
					ondelete={remove}
					copying={copying !== null}
					oncopy={() => copy(meal)}
				/>
			{/each}
		</div>

		{#if !partial}
			<div class="finish"><MarkComplete {data} {account} {offline} /></div>
		{/if}
	</div>
</div>

{#if drag.current && carried}
	<div
		class="carried"
		style:left="{drag.current.x}px"
		style:top="{drag.current.y}px"
		style:width="{Math.min(drag.current.width + 16, CARRIED_WIDTH)}px"
		aria-hidden="true"
		data-carrying
	>
		<Icon name="grip" size={20} />
		<div>
			<span class="name">{carried.name ?? 'Typed-in calories'}</span>
			<FoodTags
				entry={carried}
				amount={carried.amount === null ? '' : quantity(carried.amount, carried.amountUnit!)}
			/>
		</div>
		<strong>{carried.calories === null ? 'Unknown' : whole(carried.calories)}</strong>
	</div>
{/if}

<style>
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

	/* Lifted off its meal, to the same place under the pointer. */
	.carried {
		position: fixed;
		z-index: 4;
		display: flex;
		align-items: center;
		gap: 0.625rem;
		min-height: var(--height-row);
		padding: var(--space-1-5) var(--space-4) var(--space-1-5) 0.625rem;
		border-radius: var(--radius-message);
		background: var(--color-card);
		box-shadow:
			0 0 0 2px var(--color-main),
			var(--shadow-toast);
		pointer-events: none;
		translate: calc(-1 * var(--space-2)) calc(-1 * var(--space-2));
	}

	.carried > :global(svg) {
		color: var(--color-quiet);
	}

	.carried > div {
		flex: 1;
		min-width: 0;
	}

	.carried .name {
		display: -webkit-box;
		overflow: hidden;
		font-weight: 500;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
	}

	.carried strong {
		font-weight: 600;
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
