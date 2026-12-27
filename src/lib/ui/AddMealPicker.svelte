<!-- Says which meal food is added to, such as "Add to dinner". Pressing it picks another. -->
<script lang="ts">
	import Icon from './Icon.svelte';
	import { isMeal, MEAL_LABELS, MEALS, type Meal } from './meals.ts';

	/** Null until the device has picked one. */
	let { meal = $bindable() }: { meal: Meal | null } = $props();
</script>

<span class="picker">
	{meal ? `Add to ${MEAL_LABELS[meal].toLowerCase()}` : 'Add food'}
	<Icon name="down" size={20} />
	<!-- The list lies over the words, unseen. -->
	<select
		aria-label="Meal"
		value={meal}
		disabled={meal === null}
		onchange={(event) => {
			const chosen = event.currentTarget.value;
			if (isMeal(chosen)) meal = chosen;
		}}
	>
		{#each MEALS as option (option)}
			<option value={option}>{MEAL_LABELS[option]}</option>
		{/each}
	</select>
</span>

<style>
	.picker {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
		border-radius: var(--radius-input-small);
		font-size: var(--text-heading);
		font-weight: 700;
	}

	.picker > :global(svg) {
		color: var(--color-main);
	}

	.picker:has(select:focus-visible) {
		outline: 3px solid var(--color-main);
		outline-offset: 2px;
	}

	select {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: pointer;
		/* Any smaller, and an iPhone zooms in on it. */
		font-size: var(--text-button);
	}
</style>
