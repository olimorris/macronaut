<!--
	Looks for the same words in Open Food Facts, once its button or Enter is pressed. Picking a match saves the
	food on the install, as scanning it would.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { FoundFood } from '#lib/server/log/often.ts';
	import type { Match } from '#lib/server/open-food-facts/index.ts';
	import AddResult from './AddResult.svelte';
	import { ask } from './ask.ts';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import OffCredit from './OffCredit.svelte';

	interface Props {
		words: string;
		/** True when the results above have foods from Open Food Facts, which need its credit too. */
		credit: boolean;
		onpick: (food: FoundFood) => void;
	}

	let { words, credit, onpick }: Props = $props();

	let matches = $state.raw<Match[] | null>(null);
	let busy = $state<'searching' | 'opening' | null>(null);
	let problem = $state('');

	/** False once the words have changed, when a late answer is no use. */
	let here = true;
	onDestroy(() => (here = false));

	/** True once it has given matches, or had none. */
	export const answered = () => matches !== null;

	/** Does nothing while it's busy, or once these words have been answered. */
	export async function search() {
		if (busy || matches !== null) return;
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
		if (answer.data?.food) {
			const last = answer.data.amount as number | undefined;
			onpick({ ...(answer.data.food as FoodResult), last });
		} else problem = answer.problem ?? "Open Food Facts doesn't have that food any more.";
	}
</script>

<section aria-label="Open Food Facts">
	{#if matches === null}
		<Button variant="soft" size="large" disabled={busy !== null} onclick={search}>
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
		<Card as="ul" rows>
			{#each matches as match (match.barcode)}
				<AddResult food={match} onclick={() => pick(match)} />
			{/each}
		</Card>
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
		margin-top: var(--space-1);
		font-weight: 700;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
		text-align: center;
	}

	p:empty {
		display: none;
	}
</style>
