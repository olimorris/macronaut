<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import { ask } from '#lib/ui/ask.ts';
	import Button from '#lib/ui/Button.svelte';
	import ChevronIcon from '#lib/ui/ChevronIcon.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import { addToLog, undoAdded } from '#lib/ui/log.svelte.ts';
	import { isMeal, MEAL_LABELS, mealAt, MEALS, type Meal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import { quantity } from '#lib/ui/portion.ts';
	import SplitDay from '#lib/ui/SplitDay.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import Camera from './Camera.svelte';
	import { makeGate } from './gate.ts';
	import SessionList, { type Added } from './SessionList.svelte';

	let { data } = $props();

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => data.meal));

	/** What the sheet over the camera shows. */
	let view = $state.raw<
		| { name: 'scan' }
		| { name: 'looking' }
		/** `amount` is what they last logged of it. */
		| { name: 'found'; barcode: string; food: FoodResult; amount?: number }
		| { name: 'missing'; barcode: string }
		| { name: 'create'; barcode: string }
	>({ name: 'scan' });
	let screen: HTMLElement;
	let typed = $state('');
	/** Why the last barcode couldn't be looked up. */
	let problem = $state('');
	/** Why there's no camera, once that's known. */
	let noCamera = $state('');
	/** Everything added since this screen was opened, newest first. */
	let added = $state<Added[]>([]);
	/** What was just added, for screen readers. */
	let said = $state('');
	/** Keeps the camera from reading the packet just added while it's still in front of it. */
	const gate = makeGate();

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	/** The day and meal, to go back to Add food with. */
	let back = $derived(`?day=${data.day}${meal ? `&meal=${meal}` : ''}` as `?${string}`);

	async function lookUp(barcode: string) {
		said = '';
		view = { name: 'looking' };
		problem = '';
		const answer = await ask('lookup', { barcode });
		if (!answer.data) {
			// Kept in the field, to try again with. The camera waits, or it would ask again at once.
			typed = barcode;
			problem = answer.problem;
			view = { name: 'scan' };
		} else if (answer.data.food) {
			view = {
				name: 'found',
				barcode: String(answer.data.barcode),
				food: answer.data.food as FoodResult,
				amount: answer.data.amount as number | undefined
			};
		} else {
			view = { name: 'missing', barcode: String(answer.data.barcode) };
		}
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (view.name !== 'looking') lookUp(typed);
	}

	function scanAgain() {
		typed = '';
		problem = '';
		view = { name: 'scan' };
	}

	function create() {
		if (view.name === 'missing') view = { name: 'create', barcode: view.barcode };
	}

	/** `food` is the one that was found, with any newer values from refreshing it. */
	async function add(amount: number, food: FoodResult) {
		if (view.name !== 'found') return;
		const found = view;
		const to = meal!;
		const name = foodName(food);
		const ids = await addToLog({
			action: 'add',
			account: data.account,
			day: data.day,
			meal: to,
			what: name,
			fields: [
				['source', food.source],
				['foodId', String(food.id)],
				['amount', String(amount)]
			]
		});
		if (!ids) return;
		added.unshift({
			id: ids[0],
			name,
			amount: quantity(amount, food.per),
			meal: to,
			undoing: false,
			problem: ''
		});
		gate.hold(found.barcode);
		// They may have gone back and scanned something else while this was being saved.
		if (view !== found) return;
		said = `Added ${name} to ${MEAL_LABELS[to].toLowerCase()}`;
		scanAgain();
		// Back up to the camera, ready for the next packet. Open on its side, only this half scrolls.
		screen.scrollIntoView({ block: 'start' });
	}

	async function undo(item: Added) {
		item.undoing = true;
		item.problem = '';
		said = '';
		const problem = await undoAdded([item.id], data.account);
		item.undoing = false;
		if (problem) item.problem = problem;
		else {
			added = added.filter((other) => other.id !== item.id);
			said = `Removed ${item.name}`;
		}
	}
</script>

<svelte:head>
	<title>Scan a barcode - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<SplitDay summary={data.summary} account={data.account} route="/scan" {meal}>
	<div class="screen" bind:this={screen}>
		<div class={['camera', { small: view.name === 'create', none: noCamera }]}>
			{#if view.name === 'found' || view.name === 'missing' || view.name === 'create'}
				<!-- Focused, because what had the focus has gone. -->
				<button
					type="button"
					class="round"
					aria-label="Back to scanning"
					onclick={scanAgain}
					{@attach (button) => button.focus()}
				>
					<ChevronIcon direction="left" />
				</button>
			{:else}
				<!-- Built with `resolve`, then given its query. -->
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<a class="round" href={resolve('/add') + back} aria-label="Back to add food">
					<ChevronIcon direction="left" />
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/if}
			{#if view.name === 'found' && meal}
				<!-- Up here beside the way back, so that the panel and its button still fit. -->
				<select
					aria-label="Meal"
					value={meal}
					onchange={(event) => {
						const chosen = event.currentTarget.value;
						if (isMeal(chosen)) meal = chosen;
					}}
				>
					{#each MEALS as option (option)}
						<option value={option}>{MEAL_LABELS[option]}</option>
					{/each}
				</select>
			{/if}
			{#if !noCamera && view.name !== 'create'}
				<div class="picture">
					<Camera
						{gate}
						reading={view.name === 'scan' && !problem}
						onread={lookUp}
						onproblem={(message) => (noCamera = message)}
					/>
				</div>
			{/if}
		</div>

		<div class="sheet">
			<!-- Always here, because screen readers only announce changes to a region they know about. -->
			<p class="visually-hidden" role="status">{said}</p>
			{#if view.name === 'found' && meal}
				<AmountPanel food={view.food} start={view.amount} {meal} {back} onadd={add} />
			{:else if view.name === 'create'}
				<FoodForm
					action="{resolve('/add')}?/create"
					barcode={view.barcode}
					submit="Save food"
					onsaved={(saved) => {
						if (view.name !== 'create') return;
						const { barcode } = view;
						view = { name: 'found', barcode, food: saved.food as FoodResult };
					}}
				>
					{#snippet heading()}
						<h1>Create a food</h1>
					{/snippet}
				</FoodForm>
			{:else if view.name === 'missing'}
				<h1>Not found</h1>
				<p role="alert">
					Nobody here has added {view.barcode}, and Open Food Facts doesn't have it. Create the food
					from its label, and the next scan finds it.
				</p>
				<div class="ways">
					<Button size="large" onclick={create}>Create a food</Button>
					<Button variant="outlined" size="large" onclick={scanAgain}>Scan again</Button>
				</div>
			{:else}
				<div class="title">
					<h1>Scan a barcode</h1>
					<Button
						variant="outlined"
						href="/"
						query={data.day === data.today ? '' : `?day=${data.day}`}
					>
						Done
					</Button>
				</div>
				<!-- Always here, because screen readers only announce changes to a region they know about. -->
				<p role="status">
					{#if view.name === 'looking'}
						Looking it up…
					{:else if noCamera}
						{noCamera}
					{:else if !problem}
						Hold the barcode inside the frame, or type it.
					{/if}
				</p>
				<SessionList {added} onundo={undo} />
				<form onsubmit={submit} novalidate>
					<TextField
						variant="form"
						label="Barcode"
						inputmode="numeric"
						autocomplete="off"
						error={problem}
						bind:value={typed}
					/>
					<Button type="submit" size="large" disabled={view.name === 'looking'}>Look it up</Button>
					{#if problem && !noCamera}
						<Button variant="outlined" size="large" onclick={scanAgain}>Scan again</Button>
					{/if}
				</form>
			{/if}
		</div>
	</div>
</SplitDay>

<Notice />

<style>
	/* The camera reaches the edges of the screen, past the page's own padding. */
	.screen {
		display: flex;
		flex: 1;
		flex-direction: column;
		margin: calc(-1 * var(--page-pad-top)) calc(-1 * var(--page-pad-right))
			calc(-1 * var(--page-pad-bottom)) calc(-1 * var(--page-pad-left));
	}

	/* Dark in both themes, as in the mockup. */
	.camera {
		position: relative;
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 20rem;
		padding: var(--space-7) var(--space-5) calc(var(--space-7) + 28px);
		overflow: hidden;
		background: light-dark(var(--color-text), var(--color-soft));
	}

	.camera.none,
	.camera.small {
		flex: none;
		min-height: 0;
	}

	.picture {
		display: grid;
		flex: 1;
		place-items: center;
	}

	.round {
		position: relative;
		z-index: 1;
		display: grid;
		flex: none;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-pill);
		background: light-dark(var(--color-quiet), var(--color-line));
		color: light-dark(var(--color-bg), var(--color-text));
	}

	/* Lies over the bottom of the camera view. */
	.sheet {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		margin-top: -28px;
		padding: var(--space-7) var(--space-5) calc(var(--space-7) + var(--safe-bottom));
		border-radius: 28px 28px 0 0;
		background: var(--color-bg);
	}

	.camera.none + .sheet,
	.camera.small + .sheet {
		flex: 1;
	}

	h1 {
		font-family: var(--font-display);
		font-size: 1.625rem;
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	select {
		position: absolute;
		z-index: 1;
		top: var(--space-7);
		right: var(--space-5);
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 0;
		border-radius: var(--radius-pill);
		background: light-dark(var(--color-quiet), var(--color-line));
		color: light-dark(var(--color-bg), var(--color-text));
		font-size: var(--text-medium);
		font-weight: 600;
	}

	p:empty {
		display: none;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	form,
	.ways {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	/* Less of the camera and tighter spacing, so the panel fits a short screen. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) {
		.camera:not(.none, .small) {
			min-height: 12rem;
		}

		.sheet {
			gap: var(--space-3);
			padding: var(--space-5) var(--space-4) max(var(--space-6), var(--safe-bottom));
			--panel-gap: 14px;
		}
	}

	/* The navigation column has the strip, and the camera fills its side. */
	:global(:root[data-layout='split']) .screen {
		border-radius: 0;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .screen {
			flex: none;
			width: 100%;
			max-width: 32rem;
			margin: 0;
			overflow: hidden;
			border: 1px solid var(--color-line);
			border-radius: 28px;
		}

		:global(:where(:root:not([data-layout='split']))) .sheet {
			padding-bottom: var(--space-7);
		}
	}
</style>
