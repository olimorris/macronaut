<!--
	Looks for the same words in Open Food Facts, once its button is pressed. Picking a match saves the
	food on the install, as scanning it would.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { Match } from '#lib/server/open-food-facts/index.ts';
	import { ask } from './ask.ts';
	import Button from './Button.svelte';
	import { foodName } from './food-name.ts';
	import ListRow from './ListRow.svelte';
	import OffCredit from './OffCredit.svelte';
	import { kcal } from './portion.ts';

	interface Props {
		words: string;
		/** True when the results above have foods from Open Food Facts, which need its credit too. */
		credit: boolean;
		onpick: (food: FoodResult) => void;
	}

	let { words, credit, onpick }: Props = $props();

	let matches = $state.raw<Match[] | null>(null);
	let busy = $state<'searching' | 'opening' | null>(null);
	let problem = $state('');

	/** False once the words have changed, when a late answer is no use. */
	let here = true;
	onDestroy(() => (here = false));

	async function search() {
		busy = 'searching';
		problem = '';
		const answer = await ask('searchOff', { q: words });
		if (!here) return;
		busy = null;
		if (answer.data) matches = answer.data.matches as Match[];
		else problem = answer.problem;
	}

	async function pick({ barcode }: Match) {
		if (busy) return;
		busy = 'opening';
		problem = '';
		const answer = await ask('lookup', { barcode, source: 'off' });
		if (!here) return;
		busy = null;
		if (answer.data?.food) onpick(answer.data.food as FoodResult);
		else problem = answer.problem ?? "Open Food Facts doesn't have that food any more.";
	}
</script>

<section aria-label="Open Food Facts">
	{#if matches === null}
		<Button variant="outlined" size="large" disabled={busy !== null} onclick={search}>
			Search Open Food Facts
		</Button>
	{:else if matches.length > 0}
		<h2>From Open Food Facts</h2>
	{/if}
	<!-- Always here, because screen readers only announce changes to a region they know about. -->
	<p role="status">
		{busy === 'searching'
			? 'Searching Open Food Facts…'
			: busy === 'opening'
				? 'Opening it…'
				: problem || (matches?.length === 0 ? `Open Food Facts has nothing for "${words}".` : '')}
	</p>
	{#if matches?.length}
		<div>
			{#each matches as match (match.barcode)}
				<ListRow
					title={foodName(match)}
					detail="{kcal(match.calories)} per 100 {match.per}"
					onclick={() => pick(match)}
				/>
			{/each}
		</div>
	{/if}
	{#if credit || matches?.length}
		<OffCredit />
	{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	h2 {
		color: var(--color-quiet);
		font-size: var(--text-base);
		font-weight: 600;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}

	p:empty {
		display: none;
	}
</style>
