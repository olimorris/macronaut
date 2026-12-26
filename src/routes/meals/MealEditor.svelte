<!-- Names a saved meal and says what's in it. Nothing is stored until "Save meal". -->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { Item, TypedItem } from '#lib/server/meals/index.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import Button from '#lib/ui/Button.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import DirectEntry from '#lib/ui/DirectEntry.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import FoodSearch from '#lib/ui/FoodSearch.svelte';
	import { sendForm } from '#lib/ui/forms.ts';
	import ListRow from '#lib/ui/ListRow.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { forAmount, kcal, quantity } from '#lib/ui/portion.ts';
	import type { Fields } from '#lib/ui/sender.ts';
	import TextField from '#lib/ui/TextField.svelte';
	import { startFields, typedFrom } from './typed.ts';

	interface Props {
		title: string;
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
		name: first = '',
		items: given = [],
		action,
		back,
		message,
		children
	}: Props = $props();

	// The page makes this again for another meal, so these only need the first values.
	let name = $state(untrack(() => first));
	let made = 0;
	let items = $state.raw(untrack(() => given.map((item) => ({ key: made++, item }))));

	/** What's open over the meal. An `at` is the item being changed, and none adds one. */
	let open = $state<
		| null
		| { view: 'search' }
		| { view: 'amount'; food: FoodResult; at?: number }
		| { view: 'typed'; at?: number }
	>(null);
	let query = $state('');

	let sent = $derived(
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
		if (open?.view !== 'typed' || open.at === undefined) return undefined;
		const found = items.find(({ key }) => key === (open as { at: number }).at)!.item;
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
				? `${quantity(item.amount, item.food.per)}, ${kcal(forAmount(item.food.calories, item.amount))}`
				: 'Remove it to save the meal';
		}
		const amount = item.amount === null ? '' : `${quantity(item.amount, item.amountUnit!)}, `;
		return amount + kcal(item.calories);
	}

	function put(item: Item, at: number | undefined) {
		items =
			at === undefined
				? [...items, { key: made++, item }]
				: items.map((old) => (old.key === at ? { key: at, item } : old));
		open = null;
		query = '';
	}

	function change(key: number, item: Item) {
		if (item.kind === 'typed') open = { view: 'typed', at: key };
		else if (item.food) open = { view: 'amount', food: item.food, at: key };
	}

	const amountStart = (at: number | undefined) =>
		items.find(({ key }) => key === at)?.item.amount ?? undefined;

	/** `food` is the one that's open, with any newer values from refreshing it. */
	async function putAmount(amount: number, food: FoodResult) {
		if (open?.view === 'amount') put({ kind: 'food', food, amount }, open.at);
	}

	async function putTyped(_: string, fields: Fields) {
		const at = open?.view === 'typed' ? open.at : undefined;
		put(typedFrom(Object.fromEntries(fields), changing), at);
	}
</script>

{#if open === null}
	<div class="screen">
		<PageHeader {title}>
			{#snippet actions()}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a class="round" href={back} aria-label="Close"><CloseIcon /></a>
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
			<input type="hidden" name="items" value={sent} />
		</form>

		<section aria-label="Items">
			{#if items.length === 0}
				<p>Nothing in this meal yet.</p>
			{/if}
			<div>
				{#each items as { key, item } (key)}
					<ListRow title={itemName(item)} detail={detail(item)} onclick={() => change(key, item)}>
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
				{/each}
			</div>
			<div class="ways">
				<Button variant="outlined" size="large" onclick={() => (open = { view: 'search' })}>
					Add a food
				</Button>
				<Button variant="outlined" size="large" onclick={() => (open = { view: 'typed' })}>
					Type in calories
				</Button>
			</div>
		</section>

		<p role="alert">{message}</p>
		<Button type="submit" size="large" form="meal" disabled={broken}>Save meal</Button>
		{@render children?.()}
	</div>
{:else}
	<div class="screen">
		<!-- Focused, because what had the focus has gone. -->
		<button
			type="button"
			class="round"
			aria-label="Back to the meal"
			onclick={() => (open = null)}
			{@attach (button) => button.focus()}
		>
			<ChevronIcon direction="left" />
		</button>
		{#if open.view === 'search'}
			<FoodSearch bind:query onpick={(food) => (open = { view: 'amount', food })} />
		{:else if open.view === 'amount'}
			<AmountPanel
				food={open.food}
				start={amountStart(open.at)}
				label={open.at === undefined ? 'Add to meal' : 'Change amount'}
				onadd={putAmount}
			/>
		{:else}
			<DirectEntry
				label={changing ? 'Change item' : 'Add to meal'}
				start={changing && startFields(changing)}
				amount={changing?.amountUnit
					? { start: startFields(changing).amount!, unit: changing.amountUnit }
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
		gap: var(--space-5);
		width: 100%;
		max-width: 32rem;
	}

	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	p[role='alert'] {
		color: var(--color-text);
		font-weight: 600;
	}

	p[role='alert']:empty {
		display: none;
	}

	.ways {
		display: flex;
		gap: var(--space-2);
	}

	.ways :global(.button) {
		flex: 1;
	}

	.round {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}
</style>
