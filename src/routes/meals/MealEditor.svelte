<!-- Names a saved meal and says what's in it. Nothing is stored until "Save meal". -->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { PageRouteId } from '$app/types';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { Item, TypedItem } from '#lib/server/meals/index.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Card from '#lib/ui/Card.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import DirectEntry from '#lib/ui/DirectEntry.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import { amountText, unitName, type FoodUnit } from '#lib/ui/food-unit.ts';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { forAmount, kcal } from '#lib/ui/portion.ts';
	import type { Fields } from '#lib/ui/sender.ts';
	import TextField from '#lib/ui/TextField.svelte';
	import WarningBox from '#lib/ui/WarningBox.svelte';
	import { startFields, typedFrom } from './typed.ts';

	interface Props {
		title: string;
		/** What amounts are typed and shown in. */
		foodUnit?: FoodUnit;
		name?: string;
		items?: Item[];
		/** The form action that saves. */
		action?: string;
		/** Where closing goes. */
		back: string;
		/** Why the last save was refused. */
		message?: string;
		/** Shown under "Save meal". */
		children?: Snippet;
	}

	let {
		title,
		foodUnit = 'g',
		name: first = '',
		items: given = [],
		action,
		back,
		message,
		children
	}: Props = $props();

	/** Its address, and what's put after it. */
	let [place, search] = $derived(back.split(/(?=\?)/));

	// The page makes this again for another meal, so these only need the first values.
	const unit = untrack(() => foodUnit);
	let name = $state(untrack(() => first));
	let nextKey = 0;
	let items = $state.raw(untrack(() => given.map((item) => ({ key: nextKey++, item }))));

	/** What's open over the meal. With no `itemKey`, it adds an item. */
	let open = $state<
		| null
		| { view: 'search' }
		| { view: 'amount'; food: FoodResult; itemKey?: number }
		| { view: 'typed'; itemKey?: number }
	>(null);
	let query = $state('');

	let itemsJson = $derived(
		JSON.stringify(
			items.map(({ item }) =>
				item.kind === 'food'
					? {
							kind: item.kind,
							source: item.food?.source,
							foodId: item.food?.id,
							amount: item.amount
						}
					: item
			)
		)
	);
	/** A food that's gone can't be saved again. */
	let broken = $derived(items.some(({ item }) => item.kind === 'food' && !item.food));
	let changing = $derived.by(() => {
		if (open?.view !== 'typed' || open.itemKey === undefined) return undefined;
		const found = items.find(({ key }) => key === (open as { itemKey: number }).itemKey)!.item;
		return found as TypedItem;
	});

	const itemName = (item: Item) =>
		item.kind === 'typed'
			? (item.name ?? 'Typed-in calories')
			: item.food
				? foodName(item.food)
				: 'A food that no longer exists';

	function detail(item: Item) {
		if (item.kind === 'food') {
			return item.food
				? `${amountText(item.amount, item.food.per, unit)}, ${kcal(forAmount(item.food.calories, item.amount))}`
				: 'Remove it to save the meal';
		}
		const amount =
			item.amount === null ? '' : `${amountText(item.amount, item.amountUnit!, unit)}, `;
		return amount + kcal(item.calories);
	}

	function put(item: Item, at: number | undefined) {
		items =
			at === undefined
				? [...items, { key: nextKey++, item }]
				: items.map((old) => (old.key === at ? { key: at, item } : old));
		open = null;
		query = '';
	}

	function change(key: number, item: Item) {
		if (item.kind === 'typed') open = { view: 'typed', itemKey: key };
		else if (item.food) open = { view: 'amount', food: item.food, itemKey: key };
	}

	const amountStart = (at: number | undefined) =>
		items.find(({ key }) => key === at)?.item.amount ?? undefined;

	/** `food` is the one that's open, with any newer values from refreshing it. */
	async function putAmount(amount: number, food: FoodResult) {
		if (open?.view === 'amount') put({ kind: 'food', food, amount }, open.itemKey);
	}

	async function putTyped(_: string, fields: Fields) {
		const itemKey = open?.view === 'typed' ? open.itemKey : undefined;
		put(typedFrom(Object.fromEntries(fields), changing, unit), itemKey);
	}
</script>

{#if open === null}
	<div class="screen">
		<PageHeader {title}>
			{#snippet actions()}
				<Button variant="round" label="Close" href={place as PageRouteId} query={search}>
					<CloseIcon />
				</Button>
			{/snippet}
		</PageHeader>

		<form id="meal" method="POST" {action} {@attach sendForm({ reset: false })}>
			<TextField
				variant="form"
				label="Meal name"
				name="name"
				autocomplete="off"
				bind:value={name}
			/>
			<input type="hidden" name="items" value={itemsJson} />
		</form>

		<section aria-label="Items">
			<h2>What's in it</h2>
			{#if items.length === 0}
				<p>Nothing in this meal yet.</p>
			{:else}
				<Card as="ul" rows>
					{#each items as { key, item } (key)}
						<li>
							<ListRow
								title={itemName(item)}
								detail={detail(item)}
								onclick={() => change(key, item)}
							>
								{#snippet end()}
									<Button
										variant="round"
										label="Remove {itemName(item)}"
										onclick={() => (items = items.filter((other) => other.key !== key))}
									>
										<CloseIcon />
									</Button>
								{/snippet}
							</ListRow>
						</li>
					{/each}
				</Card>
			{/if}
			<div class="ways">
				<Button variant="outlined" size="large" onclick={() => (open = { view: 'search' })}>
					Add a food
				</Button>
				<Button variant="outlined" size="large" onclick={() => (open = { view: 'typed' })}>
					Type in calories
				</Button>
			</div>
		</section>

		{#if message}<WarningBox role="alert" title="Not saved yet">{message}</WarningBox>{/if}
		<Button type="submit" size="large" form="meal" disabled={broken}>Save meal</Button>
		{@render children?.()}
	</div>
{:else}
	<div class="screen">
		<!-- Focused, because what had the focus has gone. -->
		<div class="back">
			<Button
				variant="round"
				label="Back to the meal"
				onclick={() => (open = null)}
				{@attach (button: HTMLElement) => button.focus()}
			>
				<ChevronIcon direction="left" size={22} />
			</Button>
		</div>
		{#if open.view === 'search'}
			<FoodSearch bind:query onpick={(food) => (open = { view: 'amount', food })} />
		{:else if open.view === 'amount'}
			<AmountPanel
				food={open.food}
				foodUnit={unit}
				start={amountStart(open.itemKey)}
				label={open.itemKey === undefined ? 'Add to meal' : 'Change amount'}
				onadd={putAmount}
			/>
		{:else}
			<DirectEntry
				label={changing ? 'Change item' : 'Add to meal'}
				start={changing && startFields(changing, unit)}
				amount={changing?.amountUnit
					? {
							start: startFields(changing, unit).amount,
							unit: unitName(changing.amountUnit, unit)
						}
					: undefined}
				caloriesOptional={changing !== undefined && changing.calories === null}
				onadd={putTyped}
			/>
		{/if}
	</div>
{/if}

<Notice />

<style>
	.screen {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		width: 100%;
		max-width: 32rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--gap-cards);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	.ways {
		display: flex;
		gap: var(--space-2);
	}

	.ways :global(.button) {
		flex: 1;
	}

	/* The icon lines up with the page's edge, not the space around it that can be tapped. */
	.back {
		margin: 0 0 calc(-1 * var(--space-3)) calc(-1 * var(--space-2));
	}

	:global(:root[data-layout]) .screen {
		max-width: none;
	}

	/* Open on its side, it stays left of the fold. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--page-pad-left) - var(--page-side));
	}
</style>
