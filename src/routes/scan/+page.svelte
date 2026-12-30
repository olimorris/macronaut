<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import AddMealPicker from '#lib/ui/AddMealPicker.svelte';
	import AmountPanel from '#lib/ui/AmountPanel.svelte';
	import { ask } from '#lib/ui/ask.ts';
	import Button from '#lib/ui/Button.svelte';
	import DirectEntry from '#lib/ui/DirectEntry.svelte';
	import { foodName } from '#lib/ui/food-name.ts';
	import { amountText } from '#lib/ui/food-unit.ts';
	import FoodForm from '#lib/ui/FoodForm.svelte';
	import { parseNumber } from '#lib/ui/format.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import { addToLog, notice, undoAdded } from '#lib/ui/log.svelte.ts';
	import { MEAL_LABELS, mealAt, type Meal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import { forAmount } from '#lib/ui/portion.ts';
	import type { Fields } from '#lib/ui/sender.ts';
	import SplitDay from '#lib/ui/SplitDay.svelte';
	import TextField from '#lib/ui/TextField.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import Camera, { type NoCamera } from './Camera.svelte';
	import { makeGate } from './gate.ts';
	import ScanIcon from './ScanIcon.svelte';
	import SessionList, { type Added } from './SessionList.svelte';

	let { data } = $props();

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => data.meal));

	/** What's going on. `create` has the whole screen. The rest, but for `scan` and `looking`, have the sheet to themselves. */
	let view = $state.raw<
		| { name: 'scan' }
		| { name: 'looking' }
		/** `lastAmount` is what they last logged of it. */
		| { name: 'found'; barcode: string; food: FoodResult; lastAmount?: number }
		| { name: 'missing'; barcode: string }
		| { name: 'create'; barcode: string }
		| { name: 'calories'; barcode: string }
	>({ name: 'scan' });
	let screen = $state<HTMLElement>();
	let form = $state<HTMLFormElement>();
	/** The barcode field was asked for. It's always there without a camera. */
	let typing = $state(false);
	let typed = $state('');
	/** Why the last barcode couldn't be looked up. */
	let problem = $state('');
	/** Why there's no camera, once that's known. */
	let noCamera = $state.raw<NoCamera | null>(null);
	let camera = $state<Camera>();
	/** Null while there's no torch to turn on. */
	let torch = $state<boolean | null>(null);
	/** Everything added since this screen was opened, newest first. */
	let added = $state<Added[]>([]);
	/** What was just added, for screen readers. */
	let said = $state('');
	/** Keeps the camera from reading the packet just added while it's still in front of it. */
	const gate = makeGate();

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	// Someone who has just allowed the camera comes back to it running.
	$effect(() => {
		if (!noCamera?.blocked || !navigator.permissions) return;
		let left = false;
		let permission: PermissionStatus | undefined;
		const check = () => {
			if (permission?.state === 'granted' && document.visibilityState === 'visible') {
				noCamera = null;
			}
		};
		// Not every browser lets a page ask about the camera.
		navigator.permissions.query({ name: 'camera' as PermissionName }).then(
			(status) => {
				if (left) return;
				permission = status;
				status.addEventListener('change', check);
			},
			() => {}
		);
		document.addEventListener('visibilitychange', check);
		return () => {
			left = true;
			permission?.removeEventListener('change', check);
			document.removeEventListener('visibilitychange', check);
		};
	});

	let scanning = $derived(view.name === 'scan' || view.name === 'looking');
	let fieldOpen = $derived(typing || noCamera !== null);

	/** The day and meal, to go back to Add food with. */
	let back = $derived(`?day=${data.day}${meal ? `&meal=${meal}` : ''}` as `?${string}`);

	// Today's own address has no day, so that it moves on at midnight.
	let dayQuery = $derived(data.day === data.today ? '' : `?day=${data.day}`);

	async function lookUp(barcode: string) {
		said = '';
		view = { name: 'looking' };
		problem = '';
		const answer = await ask('lookup', { barcode });
		if (!answer.data) {
			// Kept in the field, to try again with. The camera waits, or it would ask again at once.
			typed = barcode;
			typing = true;
			problem = answer.problem;
			view = { name: 'scan' };
		} else if (answer.data.food) {
			view = {
				name: 'found',
				barcode: String(answer.data.barcode),
				food: answer.data.food as FoodResult,
				lastAmount: answer.data.amount as number | undefined
			};
		} else {
			view = { name: 'missing', barcode: String(answer.data.barcode) };
		}
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (view.name !== 'looking') lookUp(typed);
	}

	async function openField() {
		typing = true;
		await tick();
		form?.querySelector('input')?.focus();
	}

	/** Back to the camera, with nothing typed. */
	function scanAgain() {
		typing = false;
		typed = '';
		problem = '';
		notice.problem = null;
		view = { name: 'scan' };
	}

	/** Goes from a barcode that nobody has to another way of adding it. */
	function instead(name: 'create' | 'calories') {
		if (view.name === 'missing') view = { name, barcode: view.barcode };
	}

	/** Logs what's in the sheet, lists it, and goes back to the camera. */
	async function log(
		what: string,
		fields: Fields,
		item: Pick<Added, 'name' | 'amount' | 'calories'>
	) {
		if (view.name !== 'found' && view.name !== 'calories') return;
		const from = view;
		const to = meal!;
		const ids = await addToLog({
			action: 'add',
			account: data.account,
			day: data.day,
			meal: to,
			what,
			fields
		});
		if (!ids) return;
		added.unshift({ id: ids[0], ...item, meal: to, undoing: false, problem: '' });
		gate.hold(from.barcode);
		// They may have gone back and scanned something else while this was being saved.
		if (view !== from) return;
		said = `Added ${what} to ${MEAL_LABELS[to].toLowerCase()}`;
		scanAgain();
		// Back up to the camera, ready for the next packet. Open on its side, only this half scrolls.
		screen?.scrollIntoView({ block: 'start' });
	}

	/** `food` is the one that was found, with any newer values from refreshing it. */
	function add(amount: number, food: FoodResult) {
		const name = foodName(food);
		const fields: Fields = [
			['source', food.source],
			['foodId', String(food.id)],
			['amount', String(amount)]
		];
		const calories = forAmount(food.calories, amount);
		return log(name, fields, {
			name,
			amount: amountText(amount, food.per, data.summary.foodUnit),
			calories
		});
	}

	function addTyped(what: string, fields: Fields) {
		const values = Object.fromEntries(fields);
		return log(what, fields, {
			name: values.name || 'Typed-in calories',
			calories: parseNumber(values.calories)
		});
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

{#snippet barcodeForm()}
	<form onsubmit={submit} novalidate bind:this={form}>
		<TextField
			variant="form"
			label="Barcode"
			inputmode="numeric"
			autocomplete="off"
			error={problem}
			bind:value={typed}
		/>
		<div class="foot">
			{#if problem && !noCamera}
				<Button variant="outlined" size="large" onclick={scanAgain}>Scan again</Button>
			{:else if added.length > 0}
				<Button variant="outlined" size="large" href="/" query={dayQuery}>Done</Button>
			{/if}
			<Button type="submit" size="large" disabled={view.name === 'looking'}>
				{view.name === 'looking' ? 'Looking it up…' : 'Look it up'}
			</Button>
		</div>
	</form>
{/snippet}

<SplitDay summary={data.summary} account={data.account} route="/scan" {meal}>
	{#if view.name === 'create'}
		<FoodForm
			title="Create a food"
			about="Everyone on this server can find it. Only you can edit it."
			back={scanAgain}
			action="{resolve('/add')}?/create"
			barcode={view.barcode}
			submit="Save food"
			onsaved={(saved) => {
				if (view.name !== 'create') return;
				const { barcode } = view;
				view = { name: 'found', barcode, food: saved.food as FoodResult };
			}}
		/>
	{:else}
		<div class={['screen', view.name]} bind:this={screen}>
			<h1 class="visually-hidden">Scan a barcode</h1>
			<!-- Always here, because screen readers only announce changes to a region they know about. -->
			<p class="visually-hidden" role="status">
				{view.name === 'looking' ? 'Looking it up…' : said}
			</p>

			<div class={['camera', { full: scanning && !fieldOpen && added.length === 0 }]}>
				{#if !noCamera}
					<Camera
						bind:this={camera}
						bind:torch
						{gate}
						found={view.name === 'found'}
						reading={view.name === 'scan' && !problem}
						onread={lookUp}
						onproblem={(why) => (noCamera = why)}
					/>
				{/if}

				<div class="bar">
					{#if !scanning || (typing && !noCamera)}
						<Button variant="round" label="Back to scanning" onclick={scanAgain}>
							<Icon name="left" size={22} />
						</Button>
					{:else}
						<Button variant="round" label="Back to add food" href="/add" query={back}>
							<Icon name="left" size={22} />
						</Button>
					{/if}
					<div class="meal">
						{#if scanning && !noCamera}<AddMealPicker bind:meal />{/if}
					</div>
					{#if torch !== null}
						<Button
							variant="round"
							label="Torch"
							aria-pressed={torch}
							onclick={() => camera?.setTorch(!torch)}
						>
							<ScanIcon name="torch" />
						</Button>
					{/if}
				</div>

				{#if scanning}
					{#if noCamera}
						<div class={['blocked', { short: added.length > 0 }]} role="alert">
							<Icon name="warning" size={20} />
							<h2>{noCamera.title}</h2>
							<p>{noCamera.detail}</p>
						</div>
					{:else}
						<div class="over">
							{#if view.name === 'looking'}
								<p>Looking it up…</p>
							{:else if !problem}
								<p>Point at {added.length > 0 ? 'the next' : 'a'} barcode</p>
							{/if}
							{#if !fieldOpen && added.length === 0}
								<Button
									variant="outlined"
									size="large"
									disabled={view.name === 'looking'}
									onclick={openField}
								>
									<ScanIcon name="keyboard" size={20} />
									Type the barcode
								</Button>
							{/if}
						</div>
					{/if}
				{/if}
			</div>

			{#if !scanning}
				<!-- Focused, because what had the focus has gone. -->
				{#key view.name}
					<section
						class="sheet"
						aria-label="Scanned barcode"
						tabindex="-1"
						{@attach (sheet) => sheet.focus({ preventScroll: true })}
					>
						{#if view.name === 'found' && meal}
							<AmountPanel
								sheet
								food={view.food}
								foodUnit={data.summary.foodUnit}
								last={view.lastAmount}
								bind:meal={() => meal!, (picked) => (meal = picked)}
								{back}
								onadd={add}
							/>
						{:else if view.name === 'calories' && meal}
							<DirectEntry {meal} onadd={addTyped} />
						{:else if view.name === 'missing'}
							<h2>We don't know this one</h2>
							<p role="alert">
								Nobody here has added {view.barcode}, and Open Food Facts doesn't have it. Create it
								from the label, and the next scan will find it.
							</p>
							<Button size="large" onclick={() => instead('create')}>Create a food</Button>
							<div class="two">
								<Button variant="outlined" size="large" onclick={scanAgain}>Scan again</Button>
								<Button
									variant="outlined"
									size="large"
									disabled={meal === null}
									onclick={() => instead('calories')}
								>
									Type calories
								</Button>
							</div>
						{/if}
					</section>
				{/key}
			{:else if fieldOpen || added.length > 0}
				<div class="sheet with-foot">
					{#if added.length > 0}
						<SessionList {added} onundo={undo} />
					{/if}
					{#if fieldOpen}
						{@render barcodeForm()}
					{:else}
						<div class="foot">
							<Button variant="outlined" size="large" onclick={openField}>
								<ScanIcon name="keyboard" size={20} />
								Type it
							</Button>
							<Button size="large" href="/" query={dayQuery}>Done</Button>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</SplitDay>

<Notice />

<style>
	/* The camera reaches the edges of the screen: past the page's own padding, and under the clock. */
	.screen {
		--under-clock: var(--safe-top);
		--sheet-foot: max(var(--space-5), calc(var(--safe-bottom) + var(--space-2)));

		display: flex;
		flex: 1;
		flex-direction: column;
		margin: calc(-1 * (var(--page-pad-top) + var(--under-clock))) calc(-1 * var(--page-pad-right))
			calc(-1 * var(--page-pad-bottom)) calc(-1 * var(--page-pad-left));
	}

	/* What covers the page under the clock would cover the camera too. */
	:global(body:has(.camera))::before {
		display: none;
	}

	/* Without a connection, the message about it is under the clock. */
	:global(.column:has(> [role='status'] > p)) .screen {
		--under-clock: 0px;
	}

	/* The same in both themes. */
	.camera {
		--behind: color-mix(in srgb, var(--color-camera) 72%, transparent);
		--frame-at: 54%;

		position: relative;
		display: flex;
		flex: 1 0 auto;
		flex-direction: column;
		min-height: 12rem;
		overflow: hidden;
		background: var(--color-camera);
		color: var(--color-oncamera);
	}

	/* Room for the frame, between the meal and what to do. */
	:is(.scan, .looking) .camera:not(:has(.blocked)) {
		min-height: 20rem;
	}

	/* The sheet lies over the foot of the picture. */
	.camera:not(.full) {
		margin-bottom: calc(-1 * var(--radius-panel));
	}

	.camera.full {
		--frame-at: 44%;
	}

	.found .camera {
		--frame-at: 57%;
	}

	.bar {
		position: relative;
		z-index: 1;
		display: grid;
		grid-template-columns: var(--tap) minmax(0, 1fr) var(--tap);
		align-items: center;
		gap: var(--space-1);
		padding: max(var(--space-1-5), var(--under-clock)) var(--space-2) 0;
	}

	.meal {
		text-align: center;
	}

	.meal,
	.over p {
		/* Readable over a pale packet. */
		text-shadow:
			0 0 6px var(--color-camera),
			0 0 12px var(--color-camera);
	}

	.meal :global(.picker svg) {
		color: inherit;
	}

	.camera :global(:focus-visible),
	.camera :global(.picker:has(select:focus-visible)) {
		outline-color: var(--color-oncamera);
	}

	.bar > :global(.button) {
		background: var(--behind);
		color: var(--color-oncamera);
	}

	.bar > :global(.button[aria-pressed='true']) {
		background: var(--color-oncamera);
		color: var(--color-camera);
	}

	.over {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		gap: 18px;
		margin-top: auto;
		padding: 0 var(--page-side) calc(var(--radius-panel) + var(--space-5));
	}

	.full .over {
		padding-bottom: var(--sheet-foot);
	}

	.over p {
		color: inherit;
		font-size: var(--text-section);
		font-weight: 600;
		text-align: center;
	}

	.over :global(.button) {
		border-color: color-mix(in srgb, var(--color-oncamera) 65%, transparent);
		background: var(--behind);
		color: var(--color-oncamera);
	}

	.blocked {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		padding: 13dvh var(--space-5) calc(var(--radius-panel) + var(--space-5));
		text-align: center;
	}

	.blocked.short {
		padding-top: var(--space-3);
	}

	.blocked p {
		max-width: 28rem;
		color: inherit;
	}

	.sheet {
		position: relative;
		z-index: 1;
		display: flex;
		flex: none;
		flex-direction: column;
		gap: var(--space-3-5);
		padding: 18px var(--page-side) var(--sheet-foot);
		border-radius: var(--radius-panel) var(--radius-panel) 0 0;
		background: var(--color-card);
	}

	/* It's only focused to say where the page has got to. */
	.sheet:focus {
		outline: none;
	}

	.with-foot {
		padding-bottom: 0;
	}

	h2 {
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: 1.2;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	form {
		display: flex;
		flex-direction: column;
		gap: var(--space-3-5);
	}

	.two,
	.foot {
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		gap: var(--space-2);
	}

	/* Stays in reach however long the list gets. */
	.foot {
		position: sticky;
		bottom: 0;
		z-index: 1;
		margin-top: calc(-1 * var(--space-1-5));
		padding: var(--space-1-5) 0 var(--sheet-foot);
		background: var(--color-card);
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .screen {
		--sheet-foot: max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
	}

	/* What's below the sheet scrolls in here. If the page did, the strip beside it would go too. */
	:global(:root[data-layout='column']) .screen.found {
		height: 100dvh;
		overflow-y: auto;
	}

	/* This side scrolls, not the page, and what sticks stops at its padding. */
	:global(:root[data-layout='split']) {
		.screen {
			--under-clock: 0px;
		}

		.foot {
			bottom: calc(-1 * var(--page-pad-bottom));
		}
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .screen {
			--under-clock: 0px;
			--sheet-foot: var(--space-5);

			flex: none;
			width: 100%;
			max-width: 32rem;
			margin: 0;
			overflow: hidden;
			border-radius: var(--radius-panel);
			box-shadow: var(--color-shadow);
		}

		:global(:where(:root:not([data-layout='split']))) .camera {
			min-height: 20rem;
		}

		:global(:where(:root:not([data-layout='split']))) .camera.full {
			min-height: 32rem;
		}

		:global(:where(:root:not([data-layout='split']))) .blocked {
			padding-top: var(--space-7);
		}
	}
</style>
