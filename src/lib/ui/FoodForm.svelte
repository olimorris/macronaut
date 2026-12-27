<!--
	A food's name and label values, for creating a food, editing one, or fixing an Open Food Facts
	food. It's the whole screen, with its own way back, which asks before losing anything typed. The
	server reads it with `foods/form.ts`.
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import type { PageRouteId } from '$app/types';
	import { lostConnection } from '#lib/offline/connection.svelte.ts';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import ChevronIcon from './ChevronIcon.svelte';
	import CloseIcon from './CloseIcon.svelte';
	import { editable, parseNumber } from './format.ts';
	import { wasLost } from './forms.ts';
	import ListRow from './ListRow.svelte';
	import type { Nutrient } from './nutrition.ts';
	import PageHeader from './PageHeader.svelte';
	import Panel from './Panel.svelte';
	import PlusIcon from './PlusIcon.svelte';
	import { forAmount, quantity } from './portion.ts';
	import Switch from './Switch.svelte';
	import TextField from './TextField.svelte';
	import WarningBox from './WarningBox.svelte';

	type Food = Omit<FoodResult, 'id' | 'source'>;

	interface Props {
		title: string;
		/** Said under the title: who sees the food, and who can change it. */
		about: string;
		/** Where Back goes, or what it does when the form is open inside another page. */
		back: { href: PageRouteId; query?: string } | (() => void);
		/** The form action it's sent to. */
		action: string;
		/** A fix covers the name, unit and nutrition only, so the rest of the food is only shown. */
		kind?: 'created' | 'off';
		/** What's being changed. Without it, the fields start empty. */
		food?: Food;
		/** Filled in for a new food, such as one that was just scanned. */
		barcode?: string;
		submit: string;
		/** Called with the action's answer. Without it, the action is expected to redirect. */
		onsaved?: (data: Record<string, unknown>) => void;
		/** Shown under the form, such as a way to delete the food. */
		children?: Snippet;
	}

	let {
		title,
		about,
		back,
		action,
		kind = 'created',
		food,
		barcode: scanned,
		submit,
		onsaved,
		children
	}: Props = $props();

	const uid = $props.id();

	/** In the order of a label. A `part` is some of the value above it. */
	const VALUES: { nutrient: Nutrient; label: string; unit: string; part?: boolean }[] = [
		{ nutrient: 'calories', label: 'Calories', unit: 'kcal' },
		{ nutrient: 'protein', label: 'Protein', unit: 'g' },
		{ nutrient: 'carbs', label: 'Carbs', unit: 'g' },
		{ nutrient: 'sugar', label: 'Sugar', unit: 'g', part: true },
		{ nutrient: 'fat', label: 'Fat', unit: 'g' },
		{ nutrient: 'saturatedFat', label: 'Saturated fat', unit: 'g', part: true },
		{ nutrient: 'fibre', label: 'Fibre', unit: 'g' },
		{ nutrient: 'salt', label: 'Salt', unit: 'g' },
		{ nutrient: 'alcohol', label: 'Alcohol', unit: 'g' },
		{ nutrient: 'caffeine', label: 'Caffeine', unit: 'mg' }
	];

	// The form is made again for each food, so these only need the first values.
	const first = untrack(() => food);
	let name = $state(first?.name ?? '');
	/** What the values on the label are for. */
	let basis = $state<'g' | 'ml' | 'serving'>(first?.per ?? 'g');
	let serving = $state('');
	/** What a serving is measured in. */
	let servingUnit = $state<'g' | 'ml'>(first?.per ?? 'g');
	let per = $derived(basis === 'serving' ? servingUnit : basis);
	let barcode = $state(untrack(() => first?.barcode ?? scanned ?? ''));
	let typed = $state<Partial<Record<Nutrient, string>>>({});
	let portions = $state(
		(first?.portions ?? []).map((portion, key) => ({
			key,
			name: portion.name,
			amount: editable(portion.multiplier * 100),
			/** Shown as boxes to type in, not as a line of text. */
			open: false
		}))
	);
	let nextKey = portions.length;

	let problems = $state<Record<string, string>>({});
	/** It never got to the server. */
	let lost = $state(false);
	let sending = $state(false);

	/** How much the values on screen are for, or null until a serving's size is typed. */
	let weight = $derived.by(() => {
		if (basis !== 'serving') return 100;
		const size = parseNumber(serving);
		return size !== null && size > 0 ? size : null;
	});

	/** The food's own value for that much. */
	const given = (nutrient: Nutrient) =>
		weight === null ? '' : editable(forAmount(food?.[nutrient] ?? null, weight));

	/** What a field shows: what was typed, or else the food's value. */
	const shown = (nutrient: Nutrient) => typed[nutrient] ?? given(nutrient);

	/** A value that's known isn't called unknown while the serving has no size. */
	const placeholder = (nutrient: Nutrient) =>
		weight === null && (food?.[nutrient] ?? null) !== null ? '' : 'Unknown';

	function measure(next: typeof basis) {
		if (next === 'serving') servingUnit = per;
		basis = next;
	}

	/** Everything that can be changed, to tell whether anything has been. */
	const contents = () =>
		JSON.stringify([
			name,
			basis,
			basis === 'serving' && [serving, servingUnit],
			barcode,
			VALUES.map(({ nutrient }) => {
				const value = typed[nutrient];
				return value === undefined || value === given(nutrient) ? null : value;
			}),
			portions
				.filter(({ name, amount }) => name || amount)
				.map(({ name, amount }) => [name, amount])
		]);
	const start = untrack(contents);
	let changed = $derived(contents() !== start);

	let form: HTMLFormElement;
	let addPortion = $state<HTMLElement>();

	async function removePortion(row: number) {
		portions.splice(row, 1);
		// The problems are by row, and the rows after it have moved up.
		problems = Object.fromEntries(
			Object.entries(problems).flatMap(([field, problem]) => {
				const [, start, at] = field.match(/^(portion-\w+-)(\d+)$/) ?? [];
				if (!start || Number(at) < row) return [[field, problem]];
				return Number(at) === row ? [] : [[`${start}${Number(at) - 1}`, problem]];
			})
		);
		await tick();
		// What had the focus has gone.
		addPortion?.querySelector('button')?.focus();
	}

	async function openPortion(row: number) {
		portions[row].open = true;
		await tick();
		form.querySelectorAll<HTMLElement>('[name="portion-name"]')[row]?.focus();
	}

	function newPortion() {
		portions.push({ key: nextKey++, name: '', amount: '', open: true });
		return openPortion(portions.length - 1);
	}

	/** Leaves, once someone has said they want to. Null while nobody is being asked. */
	let leave = $state.raw<(() => void) | null>(null);
	/** Nothing is asked again. */
	let leaving = false;

	let link = $derived(typeof back === 'function' ? null : back);
	const inPage = () => (typeof back === 'function' ? back : null);

	function goBack() {
		if (changed) leave = inPage();
		else inPage()?.();
	}

	beforeNavigate((navigation) => {
		const { type, to, willUnload, cancel } = navigation;
		// The app itself only goes somewhere once something is saved, reset or deleted.
		if (!changed || leaving || type === 'goto') return;
		cancel();
		// The browser asks in its own words when the tab is closing.
		if (type === 'leave' || !to) return;
		const { url } = to;
		const delta = navigation.type === 'popstate' ? navigation.delta : 0;
		leave = () => {
			leaving = true;
			if (delta) history.go(delta);
			else if (willUnload) location.assign(url);
			// It's the address of a link, so it's already resolved.
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			else void goto(url);
		};
	});

	afterNavigate(() => {
		// The link can be to the page this is open in, which then stays as it was.
		if (leaving) inPage()?.();
		leaving = false;
	});

	function confirmLeave() {
		const go = leave;
		leave = null;
		go?.();
	}

	/** Focused when this takes the place of what had the focus. */
	const takeFocus = (button: HTMLElement) => {
		if (inPage()) button.focus();
	};
</script>

<div class="food-form">
	<div class="top">
		<PageHeader {title}>
			{#snippet back()}
				<Button
					variant="round"
					label="Back"
					href={link?.href}
					query={link?.query}
					onclick={link ? undefined : goBack}
					{@attach takeFocus}
				>
					<ChevronIcon direction="left" size={22} />
				</Button>
			{/snippet}
		</PageHeader>
	</div>

	{#if Object.keys(problems).length > 0}
		<WarningBox role="alert" title="Not saved yet">
			<ul class="mistakes">
				{#each Object.entries(problems) as [field, problem] (field)}
					<li>{problem}</li>
				{/each}
			</ul>
		</WarningBox>
	{/if}

	<p>{about}</p>

	<form
		id="{uid}-form"
		method="POST"
		{action}
		novalidate
		bind:this={form}
		{@attach enhance(() => {
			sending = true;
			problems = {};
			lost = false;
			return async ({ result }) => {
				if (result.type === 'failure') {
					problems = (result.data?.problems ?? {}) as Record<string, string>;
					portions.forEach((portion, row) => {
						portion.open =
							`portion-name-${row}` in problems ||
							`portion-amount-${row}` in problems ||
							!portion.name;
					});
					await tick();
					form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
				} else if (result.type === 'error') {
					// Stays on the form, so that what was typed isn't lost.
					lost = true;
					if (wasLost(result)) await lostConnection();
				} else if (result.type === 'success' && onsaved) {
					onsaved(result.data ?? {});
				} else {
					leaving = true;
					await applyAction(result);
				}
				sending = false;
			};
		})}
	>
		<div class="group">
			<TextField
				variant="form"
				label="Name"
				name="name"
				autocomplete="off"
				error={problems.name}
				bind:value={name}
			/>
			{#if kind === 'created'}
				<TextField
					variant="form"
					label="Barcode, optional"
					name="barcode"
					inputmode="numeric"
					autocomplete="off"
					error={problems.barcode}
					bind:value={barcode}
				/>
			{:else}
				<dl>
					{#if food?.brand}
						<div>
							<dt>Brand</dt>
							<dd>{food.brand}</dd>
						</div>
					{/if}
					{#if food?.barcode}
						<div>
							<dt>Barcode</dt>
							<dd>{food.barcode}</dd>
						</div>
					{/if}
				</dl>
			{/if}
		</div>

		<section class="group" aria-labelledby="{uid}-values">
			<h2 id="{uid}-values">What's in it</h2>
			<input type="hidden" name="per" value={per} />
			<input type="hidden" name="basis" value={basis === 'serving' ? 'serving' : '100'} />
			<Switch
				label="The values are"
				name="values-are"
				options={[
					{ value: 'g', label: 'Per 100 g' },
					{ value: 'ml', label: 'Per 100 ml' },
					{ value: 'serving', label: 'Per serving' }
				]}
				bind:value={() => basis, (next) => measure(next!)}
			/>
			{#if basis === 'serving'}
				<div class="serving">
					<TextField
						variant="form"
						label="Size of one serving"
						name="serving"
						inputmode="decimal"
						autocomplete="off"
						error={problems.serving}
						bind:value={serving}
					/>
					<Switch
						label="The serving is measured in"
						name="serving-unit"
						options={[
							{ value: 'g', label: 'g' },
							{ value: 'ml', label: 'ml' }
						]}
						bind:value={servingUnit}
					/>
				</div>
			{/if}
			<p class="small">
				Copy the label. Leave a value empty if it isn't there: it's saved as unknown, not 0.
			</p>
			<Card as="ul" rows>
				{#each VALUES as { nutrient, label, unit, part } (nutrient)}
					<li class={{ part }}>
						<TextField
							variant="row"
							{label}
							{unit}
							name={nutrient}
							inputmode="decimal"
							autocomplete="off"
							placeholder={placeholder(nutrient)}
							error={problems[nutrient]}
							bind:value={() => shown(nutrient), (value) => (typed[nutrient] = value)}
						/>
					</li>
				{/each}
			</Card>
		</section>

		{#if kind === 'created'}
			<section class="group" aria-labelledby="{uid}-portions">
				<h2 id="{uid}-portions">Portions, optional</h2>
				<Card as="ul" rows>
					{#each portions as portion, row (portion.key)}
						{#snippet remove()}
							<Button
								variant="round"
								label="Remove portion {portion.name}"
								onclick={() => removePortion(row)}
							>
								<CloseIcon />
							</Button>
						{/snippet}
						<li>
							{#if portion.open}
								<div class="portion">
									<TextField
										variant="form"
										label="Name, such as 1 slice"
										name="portion-name"
										autocomplete="off"
										error={problems[`portion-name-${row}`]}
										bind:value={portion.name}
									/>
									<TextField
										variant="form"
										label="Size in {per}"
										name="portion-amount"
										inputmode="decimal"
										autocomplete="off"
										error={problems[`portion-amount-${row}`]}
										bind:value={portion.amount}
									/>
									{@render remove()}
								</div>
							{:else}
								<input type="hidden" name="portion-name" value={portion.name} />
								<input type="hidden" name="portion-amount" value={portion.amount} />
								<ListRow
									title={portion.name}
									detail="{portion.amount} {per}"
									onclick={() => openPortion(row)}
									end={remove}
								/>
							{/if}
						</li>
					{/each}
					<li bind:this={addPortion}>
						<button type="button" class="add" onclick={newPortion}>
							<PlusIcon />Add a portion
						</button>
					</li>
				</Card>
			</section>
		{:else if food?.portions.length}
			<section class="group" aria-labelledby="{uid}-portions">
				<h2 id="{uid}-portions">Portions</h2>
				<Card as="ul" rows>
					{#each food.portions as portion, row (row)}
						<li>
							<ListRow title={portion.name} detail={quantity(portion.multiplier * 100, food.per)} />
						</li>
					{/each}
				</Card>
			</section>
		{/if}
	</form>

	{@render children?.()}

	<div class="foot">
		{#if lost}
			<WarningBox role="alert" title="Not saved yet">
				Check your connection, then try again.
			</WarningBox>
		{/if}
		<Button type="submit" form="{uid}-form" size="large" disabled={sending}>{submit}</Button>
	</div>
</div>

<Panel
	bind:open={() => leave !== null, (open) => !open && (leave = null)}
	title="Leave without saving?"
	detail="What you typed or changed will be lost."
>
	<div class="choices">
		<Button size="large" onclick={() => (leave = null)}>Stay here</Button>
		<Button variant="outlined" size="large" onclick={confirmLeave}>Leave</Button>
	</div>
</Panel>

<style>
	.food-form {
		--side-left: var(--page-pad-left);
		--side-right: var(--page-pad-right);

		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--gap-sections);
		width: 100%;
		max-width: 32rem;
	}

	/* As tall as in the mockups, with what's under it right below. */
	.top {
		display: grid;
		align-items: center;
		min-height: 3.5rem;
		margin: calc(-1 * var(--page-pad-top)) 0 calc(-1 * var(--gap-sections));
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
	}

	.group,
	.choices {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	p,
	dl,
	dd {
		margin: 0;
	}

	p,
	dt {
		color: var(--color-quiet);
	}

	dl {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	dl:empty {
		display: none;
	}

	dt {
		font-size: var(--text-label);
		font-weight: 600;
	}

	dd {
		font-size: var(--text-section);
		overflow-wrap: anywhere;
	}

	.small {
		font-size: var(--text-second);
	}

	.mistakes {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.serving {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 8rem;
		align-items: start;
		gap: var(--space-2);
	}

	/* Level with the box beside it, under its label. */
	.serving > :global(.switch) {
		margin-top: calc(var(--text-label) * var(--line-height) + var(--space-1-5));
	}

	.part :global(label) {
		padding-left: var(--space-3-5);
		font-weight: 400;
	}

	.portion {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--space-2);
		padding: var(--space-3) 0;
	}

	/* Level with the boxes, under their labels. */
	.portion > :global(.button) {
		margin-top: calc(var(--text-label) * var(--line-height) + var(--space-1-5) + var(--space-1));
	}

	.add {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--height-button);
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
	}

	/* A field that gets the focus isn't left under the foot. */
	form :global(input) {
		scroll-margin-block: 5rem 8rem;
	}

	/* Stays at the foot of the screen while the form scrolls. */
	.foot {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		margin: auto calc(-1 * var(--side-right)) calc(-1 * var(--page-pad-bottom))
			calc(-1 * var(--side-left));
		padding: var(--space-3) var(--side-right) calc(var(--safe-bottom) + var(--space-2))
			var(--side-left);
		border-top: 1px solid var(--color-line);
		background: var(--color-bg);
	}

	:global(:root[data-layout]) .food-form {
		max-width: none;
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .foot {
		padding-bottom: max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
	}

	/* Open on its side, on a page of its own: left of the fold. */
	:global(:root[data-layout='split']) .food-form {
		max-width: calc(50vw - var(--page-pad-left) - var(--page-side));
	}

	/* Beside the day, with the same sides as on a phone. */
	:global(:root[data-layout='split'] .split-main) .food-form {
		--side-left: var(--page-side);
		--side-right: var(--page-side);

		width: auto;
		max-width: none;
		margin-right: calc(var(--page-side) - var(--page-pad-right));
		margin-left: calc(var(--page-side) - var(--page-pad-left));

		/* The side scrolls, not the page, and what sticks stops at its padding. */
		.foot {
			bottom: calc(-1 * var(--page-pad-bottom));
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .top {
			margin-top: 0;
		}

		:global(:where(:root:not([data-layout='split']))) .foot {
			position: static;
			margin: 0;
			padding: 0;
			border: 0;
		}
	}
</style>
