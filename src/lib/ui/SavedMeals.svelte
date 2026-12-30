<!--
	The saved meals on this device, to log without a connection. With one, they're in Foods and Add
	food.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { MealToLog } from '#lib/server/meals/index.ts';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import { whole } from './format.ts';
	import ListRow from './ListRow.svelte';
	import { addToLog } from './log.svelte.ts';
	import { MEAL_LABELS, mealAt, type Meal } from './meals.ts';
	import PageHeader from './PageHeader.svelte';
	import PlusIcon from './PlusIcon.svelte';
	import { kcal } from './portion.ts';

	interface Props {
		/** Whose log they're added to. */
		account: string;
		day: string;
		today: string;
		/** Null to have the device pick one from its own clock. */
		meal: Meal | null;
		/** Null if none are saved on this device. */
		meals: MealToLog[] | null;
		/** Always so, as this only shows without the server. */
		fromDevice?: true;
	}

	let { account, day, today, meal: asked, meals }: Props = $props();

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => asked));
	/** The saved meal waiting for the server. */
	let adding = $state<number | null>(null);

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	$effect(() => {
		connection.keepPageOpen = adding !== null;
		return () => (connection.keepPageOpen = false);
	});

	let query = $derived(`?day=${day}${meal ? `&meal=${meal}` : ''}`);

	const allUnknown = ({ toLog }: MealToLog) =>
		toLog.every(({ values }) => values.calories === null);
	/** Whether its calories are shown with a +. */
	const hasGap = (meal: MealToLog) => !meal.broken && meal.calories.incomplete && !allUnknown(meal);

	function detail(meal: MealToLog): string | [string, string] {
		const { itemIds, calories, broken } = meal;
		if (broken) return 'Has a food that no longer exists';
		const count = itemIds.length === 1 ? '1 item' : `${itemIds.length} items`;
		if (allUnknown(meal)) return `${count}, ${kcal(null)}`;
		const total = `${count}, ${whole(calories.value)}`;
		return hasGap(meal) ? [total, ' kcal'] : `${total} kcal`;
	}

	async function add({ id, name, itemIds, toLog }: MealToLog) {
		adding = id;
		const added = await addToLog({
			action: 'saved',
			account,
			day,
			meal: meal!,
			what: name,
			fields: [
				['saved', String(id)],
				...itemIds.map((item): [string, string] => ['from', `${item}`])
			],
			count: itemIds.length,
			items: toLog
		});
		if (added) {
			// Back to Today, which shows the entries and offers to undo them.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(day === today ? resolve('/') : `${resolve('/')}?day=${day}`);
		}
		adding = null;
	}
</script>

<svelte:head>
	<title>Saved meals - Macronaut</title>
</svelte:head>

<div class="screen">
	<PageHeader title="Saved meals">
		{#snippet actions()}
			<Button variant="round" label="Close" href="/add" {query}><CloseIcon /></Button>
		{/snippet}
	</PageHeader>

	<p>Creating and changing saved meals needs a connection.</p>

	{#if !meals}
		<p>None are saved on this device yet. Open Macronaut once with a connection.</p>
	{:else if meals.length === 0}
		<p>Meals you save will show here, to add in one tap.</p>
	{:else}
		{#if meal}<p>Adding to {MEAL_LABELS[meal].toLowerCase()}.</p>{/if}
		<Card as="ul" rows>
			{#each meals as one (one.id)}
				<li>
					<ListRow title={one.name} detail={detail(one)}>
						{#snippet end()}
							<Button
								variant="round"
								tinted
								label="Add {one.name}"
								disabled={meal === null || adding !== null || one.broken}
								onclick={() => add(one)}
							>
								<PlusIcon />
							</Button>
						{/snippet}
					</ListRow>
				</li>
			{/each}
		</Card>
		{#if meals.some(hasGap)}
			<p class="small">+ means a food's calories are unknown, so the total may be higher.</p>
		{/if}
	{/if}
</div>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
		width: 100%;
		max-width: 32rem;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	.small {
		font-size: var(--text-second);
	}
</style>
