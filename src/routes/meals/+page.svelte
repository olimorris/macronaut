<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import Button from '#lib/ui/Button.svelte';
	import CloseIcon from '#lib/ui/CloseIcon.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { addToLog } from '#lib/ui/log.svelte.ts';
	import { MEAL_LABELS, mealAt, type Meal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import PlusIcon from '#lib/ui/PlusIcon.svelte';
	import { kcal } from '#lib/ui/portion.ts';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();

	/** Null until the device has picked one, unless the address says. */
	let meal = $state<Meal | null>(untrack(() => data.meal));
	/** The saved meal waiting for the server. */
	let adding = $state<number | null>(null);

	onMount(() => {
		meal ??= mealAt(new Date());
	});

	let query = $derived(`?day=${data.day}${meal ? `&meal=${meal}` : ''}`);

	type Saved = (typeof data.meals)[number];

	function detail({ items, calories, broken }: Saved) {
		if (broken) return 'Has a food that no longer exists';
		const count = items.length === 1 ? '1 item' : `${items.length} items`;
		return `${count}, ${kcal(calories.value)}${calories.incomplete ? ', incomplete' : ''}`;
	}

	async function add({ id, name, items }: Saved) {
		adding = id;
		const added = await addToLog({
			action: 'saved',
			day: data.day,
			meal: meal!,
			what: name,
			fields: [
				['saved', String(id)],
				...items.map((item): [string, string] => ['from', `${item}`])
			],
			count: items.length
		});
		if (added) {
			// Back to Today, which shows the entries and offers to undo them.
			const today = data.day === data.today;
			// eslint-disable-next-line svelte/no-navigation-without-resolve
			await goto(today ? resolve('/') : `${resolve('/')}?day=${data.day}`);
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

<TimeZone known={data.timeZone} />

<div class="screen">
	<PageHeader title="Saved meals">
		{#snippet actions()}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a class="close" href="{resolve('/add')}{query}" aria-label="Close"><CloseIcon /></a>
		{/snippet}
	</PageHeader>

	{#if data.meals.length === 0}
		<p>Meals you save will show here, to add in one tap.</p>
	{:else}
		<div>
			{#if meal}
				<p>Adding to {MEAL_LABELS[meal].toLowerCase()}. Tap a name to edit it.</p>
			{/if}
			{#each data.meals as saved (saved.id)}
				<!-- eslint-disable svelte/no-navigation-without-resolve -->
				<ListRow
					title={saved.name}
					detail={detail(saved)}
					onclick={() => goto(resolve('/meals/[id]', { id: `${saved.id}` }) + query)}
				>
					{#snippet end()}
						<Button
							variant="round"
							tinted
							label="Add {saved.name}"
							disabled={meal === null || adding !== null}
							onclick={() => add(saved)}
						>
							<PlusIcon />
						</Button>
					{/snippet}
				</ListRow>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			{/each}
		</div>
	{/if}

	<div class="new">
		<Button variant="outlined" size="large" href="/meals/new" {query}>New meal</Button>
	</div>
</div>

<Notice />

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
		.new {
			margin-top: 0;
		}
	}
</style>
