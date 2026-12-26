<!-- The saved meals, online and offline. Offline they can be added, and not changed. -->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { MealToLog } from '#lib/server/meals/index.ts';
	import Button from './Button.svelte';
	import CloseIcon from './CloseIcon.svelte';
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
		/** Shown without the server, from what's saved. */
		saved?: boolean;
	}

	let { account, day, today, meal: asked, meals, saved = false }: Props = $props();

	let offline = $derived(saved || connection.offline);

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => asked));
	/** The saved meal waiting for the server. */
	let adding = $state<number | null>(null);

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	$effect(() => {
		connection.busy = adding !== null;
		return () => (connection.busy = false);
	});

	let query = $derived(`?day=${day}${meal ? `&meal=${meal}` : ''}`);

	function detail({ itemIds, calories, broken }: MealToLog) {
		if (broken) return 'Has a food that no longer exists';
		const count = itemIds.length === 1 ? '1 item' : `${itemIds.length} items`;
		return `${count}, ${kcal(calories.value)}${calories.incomplete ? ', incomplete' : ''}`;
	}

	async function add({ id, name, itemIds, broken, toLog }: MealToLog) {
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
			// The server says why a meal with a missing food can't be added.
			items: broken ? undefined : toLog
		});
		if (added) {
			// Back to Today, which shows the entries and offers to undo them.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(day === today ? resolve('/') : `${resolve('/')}?day=${day}`);
		} else if (!connection.offline) {
			// The meal may have changed since the list was read.
			await invalidateAll();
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
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="close" href="{resolve('/add')}{query}" aria-label="Close"><CloseIcon /></a>
		{/snippet}
	</PageHeader>

	{#if offline}
		<p>Creating and changing saved meals needs a connection.</p>
	{/if}

	{#if !meals}
		<p>None are saved on this device yet. Open Macronaut once with a connection.</p>
	{:else if meals.length === 0}
		<p>Meals you save will show here, to add in one tap.</p>
	{:else}
		<div>
			{#if meal}
				<p>
					Adding to {MEAL_LABELS[meal].toLowerCase()}.{offline ? '' : ' Tap a name to edit it.'}
				</p>
			{/if}
			{#each meals as one (one.id)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<ListRow
					title={one.name}
					detail={detail(one)}
					onclick={offline
						? undefined
						: () => goto(resolve('/meals/[id]', { id: `${one.id}` }) + query)}
				>
					{#snippet end()}
						<Button
							variant="round"
							tinted
							label="Add {one.name}"
							disabled={meal === null || adding !== null || (offline && one.broken)}
							onclick={() => add(one)}
						>
							<PlusIcon />
						</Button>
					{/snippet}
				</ListRow>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/each}
		</div>
	{/if}

	{#if !offline}
		<div class="new">
			<Button variant="outlined" size="large" href="/meals/new" {query}>New meal</Button>
		</div>
	{/if}
</div>

<style>
	.screen {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-6);
		width: 100%;
		max-width: 32rem;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	.close {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}

	.new {
		display: flex;
		flex-direction: column;
		margin-top: auto;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .new {
			margin-top: 0;
		}
	}
</style>
