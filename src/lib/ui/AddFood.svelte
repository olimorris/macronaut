<!--
	Add food, online and offline. Foods, saved meals and recipes are in one place. Offline it only has
	what's saved on the device.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { showsSince, toLog } from '#lib/offline/waiting.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { FoundFood, OftenFoods } from '#lib/server/log/often.ts';
	import type { MealToLog } from '#lib/server/meals/index.ts';
	import AddMealPicker from './AddMealPicker.svelte';
	import AmountPanel from './AmountPanel.svelte';
	import BarcodeIcon from './BarcodeIcon.svelte';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import DirectEntry from './DirectEntry.svelte';
	import { foodName } from './food-name.ts';
	import { amountText, type FoodUnit } from './food-unit.ts';
	import FoodForm from './FoodForm.svelte';
	import FoodSearch from './FoodSearch.svelte';
	import { whole } from './format.ts';
	import ListRow from './ListRow.svelte';
	import OffCredit from './OffCredit.svelte';
	import { addToLog, lastSent, notice } from './log.svelte.ts';
	import { MEAL_LABELS, mealAt, type Meal } from './meals.ts';
	import PlusIcon from './PlusIcon.svelte';
	import { forAmount, kcal } from './portion.ts';
	import type { Fields } from './sender.ts';
	import Switch from './Switch.svelte';
	import WarningBox from './WarningBox.svelte';

	interface Props {
		/** Whose log it's added to. */
		account: string;
		day: string;
		today: string;
		/** What amounts are typed and shown in. */
		foodUnit?: FoodUnit;
		/** Null to have the device pick one from its own clock. */
		meal: Meal | null;
		/** Null if none are saved on this device. */
		often: OftenFoods | null;
		/** Null if none are saved on this device. */
		meals: MealToLog[] | null;
		/** They can only be added with a connection. */
		recipes?: FoundFood[];
		/** A food to open the amount panel on. */
		picked?: FoundFood | null;
		/** Shown without the server, from what's saved. */
		fromDevice?: boolean;
		/** When that was saved, in milliseconds. */
		savedAt?: number;
	}

	let {
		account,
		day,
		today,
		foodUnit = 'g',
		meal: asked,
		often,
		meals,
		recipes = [],
		picked = null,
		fromDevice = false,
		savedAt
	}: Props = $props();

	let offline = $derived(fromDevice || connection.offline);

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => asked));
	let query = $state('');
	let tab = $state<'foods' | 'meals' | 'recipes'>('foods');
	/** Recipes need a connection. The choice is kept for when it's back. */
	let showing = $derived(offline && tab === 'recipes' ? 'foods' : tab);
	/**
	 * What's open: a food's amount or typed-in values, over the list, or a new food in its place. A
	 * food that's `often` logged can wait on the device.
	 */
	let open = $state.raw<
		| { food: FoodResult; start?: number; last?: number; often?: boolean }
		| 'direct'
		| 'create'
		| null
	>(untrack(() => (picked ? { food: picked, last: picked.last } : null)));

	/** The rows whose + is waiting for the server. */
	let adding = $state<string[]>([]);
	/** The last one that went through, whose + is a tick until its message goes. */
	let added = $state.raw<{ row: string; ids: string[] } | null>(null);

	/** Adding a food changes which are logged most, and a list mustn't move while it's being used. */
	let listed = $state.raw(untrack(() => often));

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	// An amount that's being chosen would be lost if the page was opened again, and so would Undo.
	$effect(() => {
		const canUndo = notice.lastChange?.onDevice === true && notice.lastChange.day === day;
		connection.keepPageOpen = open !== null || adding.length > 0 || canUndo;
		return () => (connection.keepPageOpen = false);
	});

	let title = $derived(meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food');
	let mealQuery = $derived(`?day=${day}${meal ? `&meal=${meal}` : ''}`);
	// Today's own address has no day, so that it moves on at midnight.
	let dayQuery = $derived(day === today ? '' : `?day=${day}`);

	/** Brings someone back here from editing the food that's open. */
	let back = $derived(`?meal=${meal}${day === today ? '' : `&day=${day}`}` as `?${string}`);

	function show(next: typeof open) {
		// It was said in the panel that's closing.
		notice.problem = null;
		open = next;
	}

	let loadedAt = 0;
	// Set each time the server sends the lists. Not a `$derived`, which waits until it's first read:
	// that can be after an entry was sent, which would then look like it's in the lists.
	$effect.pre(() => {
		loadedAt = savedAt ?? (often && Date.now()) ?? 0;
	});

	/** What was last logged of a food, with anything added or undone here since the server said. */
	function lastOf(food: FoodResult, last: number | undefined) {
		const mine = entriesOf(account)
			.filter(
				(entry) =>
					entry.food?.source === food.source &&
					entry.food.foodId === food.id &&
					entry.values.amountUnit === food.per &&
					showsSince(entry, loadedAt)
			)
			.sort((a, b) => a.place - b.place);
		return mine.at(-1)?.values.amount ?? lastSent(account, food, loadedAt, last);
	}

	const openFood = (food: FoundFood) => show({ food, last: lastOf(food, food.last) });

	const same = (a: FoodResult, b: FoodResult) => a.source === b.source && a.id === b.id;

	function openOften({ food, amount, last }: OftenFoods[Meal][number]) {
		// The list on screen can be older than what the server last sent.
		const now = Object.values(often ?? {})
			.flat()
			.find((row) => same(row.food, food));
		show({ food, start: amount, last: lastOf(food, now ? now.last : last), often: true });
	}

	type Add = Omit<Parameters<typeof addToLog>[0], 'account' | 'day' | 'meal'>;

	/** Only an often-logged food can wait on the device. Any other has to be saved straight away. */
	const foodToAdd = (
		food: FoodResult,
		amount: number,
		{ isOften = false, previousAmount }: { isOften?: boolean; previousAmount?: number }
	): Add => ({
		action: 'add',
		what: foodName(food),
		fields: [
			['source', food.source],
			['foodId', String(food.id)],
			['amount', String(amount)]
		],
		items: isOften ? [toLog(food, amount)] : undefined,
		eaten: { food, amount, previousAmount }
	});

	const mealToAdd = ({ id, name, itemIds, toLog }: MealToLog): Add => ({
		action: 'saved',
		what: name,
		fields: [
			['saved', String(id)],
			...itemIds.map((item): [string, string] => ['from', `${item}`])
		],
		count: itemIds.length,
		items: toLog
	});

	/** Adds something, then goes to Today, which shows it and offers to undo it. */
	async function addAndLeave(add: Add) {
		if (await addToLog({ account, day, meal: meal!, ...add })) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(resolve('/') + dayQuery);
		}
	}

	/** `food` is the one that was opened, with any newer values from refreshing it. */
	async function addOpened(amount: number, food: FoodResult) {
		if (open === null || typeof open !== 'object') return;
		await addAndLeave(
			foodToAdd(food, amount, { isOften: open.often, previousAmount: lastOf(food, open.last) })
		);
	}

	const addTyped = (what: string, fields: Fields) => addAndLeave({ action: 'add', what, fields });

	/** Adds a row in one tap, and stays here for the next one. */
	async function addRow(row: string, add: Add) {
		// The button isn't disabled meanwhile, as that would take the focus from it.
		if (adding.includes(row)) return;
		adding.push(row);
		const ids = await addToLog({ account, day, meal: meal!, ...add });
		adding.splice(adding.indexOf(row), 1);
		if (ids) {
			added = { row, ids };
			const refused = entriesOf(account).find(
				(entry) => ids.includes(entry.id) && entry.state === 'refused'
			);
			if (refused) {
				notice.problem = `Couldn't save ${add.what}. ${refused.problem?.message} You can change or discard it on Today.`;
			}
		} else if (add.action === 'saved' && !connection.offline) {
			// The meal may have changed since the list was read.
			await invalidateAll();
		}
	}

	const isAdded = (row: string) =>
		(adding.includes(row) && notice.lastChange?.onDevice) ||
		(added?.row === row && notice.lastChange?.ids[0] === added.ids[0]);

	function addMeal(row: string, saved: MealToLog) {
		if (!saved.broken) return void addRow(row, mealToAdd(saved));
		notice.lastChange = null;
		notice.problem = `${saved.name} has a food that no longer exists. Edit the meal to remove it.`;
	}

	/** One portion of a recipe, in grams. */
	const portionOf = (recipe: FoodResult) => recipe.portions[0].multiplier * 100;

	const allUnknown = ({ toLog }: MealToLog) =>
		toLog.every(({ values }) => values.calories === null);
	/** Whether its calories are shown with a +. */
	const hasGap = (meal: MealToLog) => !meal.broken && meal.calories.incomplete && !allUnknown(meal);

	function mealDetail(meal: MealToLog): Row['detail'] {
		const { broken, toLog, calories } = meal;
		if (broken) return 'Has a food that no longer exists';
		const names = toLog.map(({ values }) => values.name ?? 'typed-in calories').join(', ');
		if (allUnknown(meal)) return `${names}. ${kcal(null)}`;
		const total = `${names}. ${whole(calories.value)}`;
		return hasGap(meal) ? [total, ' kcal'] : `${total} kcal`;
	}

	interface Row {
		key: string;
		name: string;
		detail: string | [string, string];
		open?: () => void;
		add: (row: string) => void;
	}

	let rows = $derived.by((): Row[] => {
		if (showing === 'meals') {
			return (meals ?? []).map((one) => ({
				key: `meal-${one.id}`,
				name: one.name,
				detail: mealDetail(one),
				open: offline
					? undefined
					: // eslint-disable-next-line svelte/no-navigation-without-resolve
						() => void goto(resolve('/meals/[id]', { id: `${one.id}` }) + mealQuery),
				add: (row) => addMeal(row, one)
			}));
		}
		if (showing === 'recipes') {
			return recipes.map((food) => ({
				key: `recipe-${food.id}`,
				name: foodName(food),
				detail: `1 portion, ${amountText(portionOf(food), food.per, foodUnit)}, ${kcal(forAmount(food.calories, portionOf(food)))}`,
				open: () => openFood(food),
				add: (row) =>
					void addRow(
						row,
						foodToAdd(food, portionOf(food), { previousAmount: lastOf(food, food.last) })
					)
			}));
		}
		return (meal && listed ? listed[meal] : []).map((one) => ({
			key: `often-${one.food.source}-${one.food.id}`,
			name: foodName(one.food),
			detail: `${amountText(one.amount, one.food.per, foodUnit)}, ${kcal(forAmount(one.food.calories, one.amount))}`,
			open: () => openOften(one),
			add: (row) =>
				void addRow(
					row,
					foodToAdd(one.food, one.amount, {
						isOften: true,
						previousAmount: lastOf(one.food, one.last)
					})
				)
		}));
	});

	/** Whether "Often at" is showing a food from Open Food Facts, which has to be credited. */
	let credit = $derived(
		showing === 'foods' &&
			meal !== null &&
			(listed?.[meal].some(({ food }) => food.source === 'off') ?? false)
	);

	/** Said when there are no rows. */
	let emptyMessage = $derived.by(() => {
		if (showing === 'recipes')
			return 'Recipes will show here. Everyone on this install can log them.';
		if (!(showing === 'meals' ? meals : listed)) {
			return 'None are saved on this device yet. Open Macronaut once with a connection.';
		}
		if (showing === 'meals') return 'Meals you save will show here, to add in one tap.';
		return meal && `Foods you log at ${MEAL_LABELS[meal].toLowerCase()} will show here.`;
	});

	const MEALS_TAB = { value: 'meals', label: 'Saved meals' } as const;
</script>

<svelte:head>
	<title>{title} - Macronaut</title>
</svelte:head>

{#snippet lists()}
	<Switch
		label="What to add"
		options={offline
			? [{ value: 'foods', label: 'Often' }, MEALS_TAB]
			: [{ value: 'foods', label: 'Foods' }, MEALS_TAB, { value: 'recipes', label: 'Recipes' }]}
		bind:value={() => showing, (next) => (tab = next!)}
	/>
	{#if showing === 'foods' && meal}
		<h2>Often at {MEAL_LABELS[meal].toLowerCase()}</h2>
	{/if}
	{#if rows.length > 0}
		<Card as="ul" rows>
			{#each rows as { key, name, detail, open, add } (key)}
				{const row = $derived(`${meal} ${key}`)}
				<li>
					<ListRow title={name} {detail} onclick={open}>
						{#snippet end()}
							<Button
								variant="round"
								tinted
								added={isAdded(row)}
								label="{isAdded(row) ? 'Added' : 'Add'} {name}"
								disabled={meal === null}
								onclick={() => add(row)}
							>
								<PlusIcon />
							</Button>
						{/snippet}
					</ListRow>
				</li>
			{/each}
		</Card>
		{#if credit}
			<OffCredit />
		{/if}
		{#if showing === 'meals' && meals?.some(hasGap)}
			<p class="small">+ means a food's calories are unknown, so the total may be higher.</p>
		{/if}
	{:else if emptyMessage}
		<p>{emptyMessage}</p>
	{/if}
{/snippet}

{#if open === 'create'}
	<FoodForm
		title="Create a food"
		about="Everyone on this server can find it. Only you can edit it."
		back={() => show(null)}
		action="?/create"
		submit="Save food"
		onsaved={(saved) => show({ food: saved.food as FoodResult })}
	/>
{:else}
	<div class="screen">
		<header>
			<h1><AddMealPicker bind:meal /></h1>
			<Button variant="round" label="Close" href="/" query={dayQuery}><CloseIcon /></Button>
		</header>

		{#if offline}
			<WarningBox icon="offline" title="No connection">
				You can add foods you often log, and saved meals. They send when you're back online with
				Macronaut open. Searching, scanning, typing in calories, recipes and creating a food need a
				connection.
			</WarningBox>
			{@render lists()}
		{:else}
			<FoodSearch
				bind:query
				onpick={openFood}
				advice="You can add it yourself with the buttons below."
			>
				{#snippet beside()}
					<Button variant="soft" size="large" href="/scan" query={mealQuery}>
						<BarcodeIcon />
						Scan
					</Button>
				{/snippet}
				{@render lists()}
			</FoodSearch>

			<div class="other-ways">
				{#if query.trim() || showing === 'foods'}
					<Button
						variant="outlined"
						size="large"
						disabled={meal === null}
						onclick={() => show('direct')}
					>
						Type in calories
					</Button>
					<Button
						variant="outlined"
						size="large"
						disabled={meal === null}
						onclick={() => show('create')}
					>
						Create a food
					</Button>
				{:else if showing === 'meals'}
					<Button variant="outlined" size="large" href="/meals/new" query={mealQuery}>
						<PlusIcon />
						New saved meal
					</Button>
				{:else}
					<Button variant="outlined" size="large" href="/recipes/new">
						<PlusIcon />
						New recipe
					</Button>
				{/if}
			</div>
		{/if}

		<!-- Kept if the connection drops, with whatever was typed. -->
		{#if meal && open === 'direct'}
			<DirectEntry {meal} onadd={addTyped} onclose={() => show(null)} />
		{:else if meal && typeof open === 'object' && open}
			<AmountPanel
				food={open.food}
				{foodUnit}
				start={open.start}
				last={open.last}
				{meal}
				{back}
				onadd={addOpened}
				onclose={() => show(null)}
			/>
		{/if}
	</div>
{/if}

<style>
	.screen {
		--side-left: var(--page-pad-left);
		--side-right: var(--page-pad-right);

		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-3);
		width: 100%;
		max-width: 32rem;
	}

	/* As tall as the page's top padding and the picker, so the search box is right under it. */
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
		min-height: 3.5rem;
		margin: calc(-1 * var(--page-pad-top)) calc(-1 * var(--space-2)) calc(-1 * var(--space-3)) 0;
	}

	h1 {
		font-size: var(--text-heading);
	}

	h2 {
		margin-top: var(--space-1);
		font-weight: 700;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	.small {
		font-size: var(--text-second);
	}

	/* Stays at the foot of the screen while the list scrolls. */
	.other-ways {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		gap: var(--space-2);
		margin: auto calc(-1 * var(--side-right)) calc(-1 * var(--page-pad-bottom))
			calc(-1 * var(--side-left));
		padding: var(--space-3) var(--side-right) calc(var(--safe-bottom) + var(--space-2))
			var(--side-left);
		border-top: 1px solid var(--color-line);
		background: var(--color-bg);
	}

	.other-ways > :global(.button) {
		flex: 1 1 0;
		padding-inline: var(--space-2);
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) {
		.other-ways {
			padding-bottom: max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
		}

		/* Above the buttons, which have the foot of the screen here. */
		&:has(.other-ways) :global(.place) {
			bottom: calc(max(2.625rem, var(--safe-bottom) + var(--space-2)) + 4.5rem);
		}
	}

	/* The same sides as on a phone. */
	:global(:root[data-layout='split']) .screen {
		--side-left: var(--page-side);
		--side-right: var(--page-side);

		width: auto;
		margin-right: calc(var(--page-side) - var(--page-pad-right));
		margin-left: calc(var(--page-side) - var(--page-pad-left));

		/* The side scrolls, not the page, and what sticks stops at its padding. */
		.other-ways {
			bottom: calc(-1 * var(--page-pad-bottom));
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) header {
			margin-top: 0;
		}

		:global(:where(:root:not([data-layout='split']))) .other-ways {
			position: static;
			margin: 0;
			padding: 0;
			border: 0;
		}
	}
</style>
