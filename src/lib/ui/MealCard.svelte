<!--
	One of a day's meals: its name, total and foods, with ways to add to it. A phone and a folding phone
	list the foods, and a wide screen has them in a table.
-->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { resolve } from '$app/paths';
	import type { ShownDay, ShownEntry } from '#lib/offline/waiting.ts';
	import Button from './Button.svelte';
	import FoodTags from './FoodTags.svelte';
	import { isFolded, toggleFolded } from './folded-meals.svelte.ts';
	import { whole } from './format.ts';
	import Icon from './Icon.svelte';
	import { orMore } from './MacroBar.svelte';
	import PlusIcon from './PlusIcon.svelte';
	import { quantity } from './portion.ts';
	import type { createSwipe } from './swipe.svelte.ts';
	import WaitingEntry from './WaitingEntry.svelte';

	interface Props {
		meal: ShownDay['meals'][number];
		day: string;
		offline: boolean;
		/** The food being dragged, wherever it's from. */
		moving?: string;
		/** A food would move here if it was dropped now. */
		landing: boolean;
		/** Lets a food be dragged to another meal, and swiped if it's in the list. */
		draggable: (entry: ShownEntry, swipes?: boolean) => Attachment<HTMLElement>;
		swipe: ReturnType<typeof createSwipe>;
		ondelete: (id: string) => void;
		/** A copy is on its way to the server. */
		copying: boolean;
		oncopy: () => void;
	}

	let { meal, day, offline, moving, landing, draggable, swipe, ondelete, copying, oncopy }: Props =
		$props();

	const uid = $props.id();

	const COLUMNS = ['Food', 'Amount', 'kcal', 'Protein', 'Carbs', 'Fat'];

	let { label, entries } = $derived(meal);
	let word = $derived(label.toLowerCase());
	// What couldn't be saved has to be seen, so that meal has nothing to fold.
	let folds = $derived(
		entries.length > 0 && !entries.some(({ waiting }) => waiting?.state === 'refused')
	);
	let open = $derived(!folds || !isFolded(meal.meal));

	const name = (entry: ShownEntry) => entry.name ?? 'Typed-in calories';
	const amount = ({ amount, amountUnit }: ShownEntry) =>
		amount === null ? '' : quantity(amount, amountUnit!);
	/** What hasn't been sent opens from this device. */
	const href = ({ id, waiting }: ShownEntry) =>
		resolve(waiting ? '/today/waiting/[id]' : '/today/entry/[id]', { id });
</script>

<section class={['meal', { landing }]} data-meal={meal.meal} aria-labelledby="{uid}-name">
	<div class="head">
		<h2 id="{uid}-name">
			{#if folds}
				<button
					type="button"
					class="fold"
					aria-expanded={open}
					onclick={() => toggleFolded(meal.meal)}
				>
					{label}
					<Icon name="down" size={20} />
				</button>
			{:else}
				{label}
			{/if}
		</h2>
		{#if entries.length > 0}
			<p class="total">
				<strong>
					{whole(meal.calories.value)}
				</strong>{#if meal.calories.incomplete}{@render orMore()}{/if}
				<small>kcal</small>
			</p>
		{:else if meal.copy.length > 0}
			{#if offline}
				<p class="quiet copy">Copying needs a connection</p>
			{:else}
				<button
					type="button"
					class="text copy"
					aria-label="Copy yesterday's {word}"
					disabled={copying}
					onclick={oncopy}
				>
					<Icon name="copy" size={20} />
					Copy yesterday
				</button>
			{/if}
		{/if}
		<Button
			variant="round"
			tinted
			label="Add to {word}"
			href="/add"
			query="?day={day}&meal={meal.meal}"
		>
			<PlusIcon />
		</Button>
	</div>

	{#if !open}
		<p class="quiet brief">{entries.map(name).join(', ')}</p>
	{:else if entries.length > 0}
		<ul class="phone-only">
			{#each entries as entry (entry.id)}
				{const swiped = $derived(swipe.at(entry.id))}
				<li>
					<div class={['slide', { swiped, held: swiped?.held }]} data-swipe={entry.id}>
						<!-- Built with `resolve` above. -->
						<!-- eslint-disable svelte/no-navigation-without-resolve -->
						<a
							class={['food', { moving: moving === entry.id }]}
							href={href(entry)}
							style:translate={swiped && `${swiped.x}px`}
							{@attach draggable(entry, true)}
						>
							<!-- eslint-enable svelte/no-navigation-without-resolve -->
							<span class="what">
								<span class="name">{name(entry)}</span>
								<FoodTags {entry} amount={amount(entry)} />
							</span>
							{#if entry.calories === null}
								<span class="unknown">Unknown<span class="visually-hidden"> calories</span></span>
							{:else}
								<span class="kcal">
									{whole(entry.calories)}<span class="visually-hidden"> kcal</span>
								</span>
							{/if}
						</a>
						{#if swiped}
							<button
								type="button"
								class={['delete', { past: swiped.past }]}
								style:width="{Math.max(-swiped.x, 88)}px"
								aria-label="Delete {name(entry)}"
								data-delete
								onclick={() => swipe.remove(entry.id)}
								{@attach swipe.button}
							>
								<Icon name="bin" size={20} />
								Delete
							</button>
						{/if}
					</div>
					{#if entry.waiting}
						<WaitingEntry entry={entry.waiting} onremove={() => ondelete(entry.id)} />
					{/if}
				</li>
			{/each}
		</ul>

		<table class="wide-only">
			<thead>
				<tr>
					{#each COLUMNS as column (column)}
						<th scope="col">{column}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each entries as entry (entry.id)}
					<tr class={['row', { moving: moving === entry.id }]} {@attach draggable(entry)}>
						<th scope="row">
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
							<a href={href(entry)}>
								<span class="name">{name(entry)}</span>
								<FoodTags {entry} />
							</a>
						</th>
						<td class="quiet">{amount(entry)}</td>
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
						<tr>
							<td colspan={COLUMNS.length} class="under">
								<WaitingEntry entry={entry.waiting} onremove={() => ondelete(entry.id)} />
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	{/if}

	{#if landing}
		<p class="slot" aria-hidden="true">Move to {word}</p>
	{/if}

	<!-- The server makes a saved meal from what it has, so there has to be something there. -->
	{#if open && entries.some((entry) => !entry.waiting)}
		{#if offline}
			<p class="quiet save">Saving a meal needs a connection</p>
		{:else}
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a class="text save" href="{resolve('/meals/new')}?day={day}&meal={meal.meal}&from=today">
				Save as a meal<span class="visually-hidden">, from {word}</span>
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/if}
	{/if}
</section>

<style>
	.meal {
		position: relative;
		padding: var(--space-1-5) var(--space-1-5) var(--space-2) 1.125rem;
		border-radius: var(--radius-card);
		background: var(--color-card);
		box-shadow: var(--color-shadow);
	}

	.head {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--height-food);
	}

	h2 {
		flex: 1;
		min-width: 0;
		font-size: var(--text-meal);
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.fold {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		width: 100%;
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: none;
		color: inherit;
		font-weight: inherit;
		letter-spacing: inherit;
		text-align: left;
	}

	.fold > :global(svg) {
		color: var(--color-quiet);
		transition: rotate 0.15s;
	}

	.fold[aria-expanded='true'] > :global(svg) {
		rotate: 180deg;
	}

	@media (prefers-reduced-motion: reduce) {
		.fold > :global(svg) {
			transition: none;
		}
	}

	p {
		margin: 0;
	}

	.total small {
		color: var(--color-quiet);
		font-size: var(--text-second);
		font-weight: 500;
	}

	.quiet {
		color: var(--color-quiet);
	}

	.brief {
		overflow: hidden;
		padding: 0 var(--space-3) var(--space-2) 0;
		font-size: var(--text-second);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.text {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: none;
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
		text-decoration: none;
	}

	.text:disabled {
		color: var(--color-quiet);
		cursor: default;
	}

	p.copy,
	p.save {
		font-size: var(--text-second);
	}

	p.save {
		padding: var(--space-2) 0;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.food {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--height-food);
		padding: var(--space-1) var(--space-3) var(--space-1) 0;
		border-radius: var(--radius-input-small);
		color: var(--color-text);
		text-decoration: none;
	}

	/* The browser scrolls up and down from here. Sideways is for swiping. */
	.slide {
		position: relative;
		touch-action: pan-y pinch-zoom;
	}

	.slide.swiped {
		overflow: clip;
	}

	/* Slides over the Delete button, so it has to hide it. */
	.swiped > .food {
		position: relative;
		z-index: 1;
		border-radius: 0;
		background: var(--color-card);
		transition: translate 0.2s;
	}

	.held > .food {
		transition: none;
	}

	.delete {
		position: absolute;
		inset: 0 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-1);
		padding: 0 var(--space-2);
		border: 0;
		border-radius: var(--radius-input-small);
		background: var(--color-danger);
		color: var(--color-card);
		font-size: var(--text-label);
		font-weight: 700;
		-webkit-user-select: none;
		user-select: none;
	}

	/* Letting go deletes it, so the words come along with the finger. */
	.delete.past {
		justify-content: flex-start;
	}

	@media (prefers-reduced-motion: reduce) {
		.swiped > .food {
			transition: none;
		}
	}

	.what {
		flex: 1;
		min-width: 0;
	}

	.name {
		display: -webkit-box;
		overflow: hidden;
		font-weight: 500;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow-wrap: anywhere;
	}

	.kcal {
		font-weight: 600;
		white-space: nowrap;
	}

	.unknown {
		color: var(--color-quiet);
		font-size: var(--text-second);
		font-weight: 500;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
	}

	th,
	td {
		height: var(--tap);
		padding: var(--space-1) 0;
		font-weight: 400;
		text-align: right;
		overflow-wrap: anywhere;
	}

	tr > :first-child {
		width: 44%;
		padding-right: 0.625rem;
		text-align: left;
	}

	tr > :last-child {
		padding-right: var(--space-3);
	}

	thead th {
		height: 1.625rem;
		color: var(--color-quiet);
		font-size: var(--text-second);
		font-weight: 500;
	}

	td:nth-child(3) {
		font-weight: 700;
	}

	td.under {
		height: auto;
		padding: 0;
	}

	th a {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		min-height: 2.25rem;
		border-radius: var(--radius-input-small);
		color: var(--color-text);
		text-decoration: none;
	}

	.row:hover {
		background: var(--color-tint);
	}

	.row:global([data-draggable]) {
		cursor: grab;
	}

	/* Holding or dragging a food mustn't select its text, or open the browser's own preview. */
	.meal :global([data-draggable]) {
		-webkit-touch-callout: none;
		-webkit-user-select: none;
		user-select: none;
	}

	/* The old place of a food that's been picked up. */
	.moving {
		opacity: 0.45;
	}

	/* Where it would land. */
	.landing {
		background: var(--color-tint);
		box-shadow: 0 0 0 3px var(--color-main);
	}

	.landing .copy {
		visibility: hidden;
	}

	.slot {
		display: flex;
		align-items: center;
		min-height: var(--height-food);
		margin: 0 var(--space-3) var(--space-1-5) 0;
		padding: 0 var(--space-3-5);
		border: 2px dashed var(--color-main);
		border-radius: var(--radius-input);
		color: var(--color-main);
		font-weight: 700;
	}
</style>
