<!-- What's been added since the scan screen was opened, what it comes to, and a way to undo each. -->
<script module lang="ts">
	import type { Meal } from '#lib/ui/meals.ts';

	export interface Added {
		/** The log entry's. */
		id: string;
		name: string;
		/** With its unit, such as "200 g". Calories that were typed in have none. */
		amount?: string;
		/** Null means unknown, never zero. */
		calories: number | null;
		meal: Meal;
		undoing: boolean;
		/** Why it couldn't be undone. */
		problem: string;
	}
</script>

<script lang="ts">
	import { whole } from '#lib/ui/format.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import ListRow from '#lib/ui/ListRow.svelte';
	import { orMore } from '#lib/ui/MacroBar.svelte';
	import { MEAL_LABELS } from '#lib/ui/meals.ts';
	import { total } from '#lib/ui/nutrition.ts';
	import { kcal } from '#lib/ui/portion.ts';

	let { added, onundo }: { added: Added[]; onundo: (item: Added) => void } = $props();

	const inWords = (meal: Meal) => MEAL_LABELS[meal].toLowerCase();

	let oneMeal = $derived(added.every(({ meal }) => meal === added[0].meal));
	let calories = $derived(total(added, 'calories'));
	let allUnknown = $derived(added.every((item) => item.calories === null));

	/** Such as "30 g, 160 kcal". */
	function detail({ amount, calories, meal }: Added) {
		const parts = [amount, kcal(calories), oneMeal ? undefined : inWords(meal)].filter(Boolean);
		return parts.join(', ').replace(', Calories', ', calories');
	}
</script>

<section aria-labelledby="added">
	<div class="title">
		<h2 id="added">{added.length} added{oneMeal ? ` to ${inWords(added[0].meal)}` : ''}</h2>
		<strong>
			{#if allUnknown}
				{kcal(null)}
			{:else}
				{whole(calories.value)}{#if calories.incomplete}{@render orMore()}{/if} kcal
			{/if}
		</strong>
	</div>
	<ul>
		{#each added as item (item.id)}
			<li>
				<ListRow title={item.name} detail={detail(item)}>
					{#snippet end()}
						<button
							type="button"
							aria-label="Undo {item.name}"
							disabled={item.undoing}
							onclick={() => onundo(item)}
						>
							Undo
						</button>
					{/snippet}
				</ListRow>
				{#if item.problem}
					<p class="problem" role="alert"><Icon name="warning" size={18} />{item.problem}</p>
				{/if}
			</li>
		{/each}
	</ul>
	{#if calories.incomplete && !allUnknown}
		<p>+ means a food's calories are unknown, so the total may be higher.</p>
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: 1.2;
	}

	strong {
		font-weight: 700;
		text-align: right;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li + li {
		border-top: 1px solid var(--color-line);
	}

	button {
		min-width: 3.25rem;
		min-height: var(--tap);
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: transparent;
		color: var(--color-main);
		font-size: var(--text-label);
		font-weight: 600;
		/* Clear of the buttons that stay at the foot of the screen. */
		scroll-margin-bottom: 8rem;
	}

	button:disabled {
		color: var(--color-quiet);
		cursor: default;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}

	.problem {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		padding-bottom: var(--space-2);
		color: var(--color-danger);
		font-size: var(--text-label);
		font-weight: 600;
	}
</style>
