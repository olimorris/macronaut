<!--
	Open Food Facts' answer for the words in the search box, with the button that searches for them.
	`FoodSearch` also searches by itself when Macronaut has no match, once the words have stopped
	changing. Picking a match saves the food on the install, as scanning it would.

	The answers are kept until the person leaves the screen, so that the same words aren't sent twice.
-->
<script module lang="ts">
	import { untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { page } from '$app/state';
	import type { Match } from '#lib/server/open-food-facts/index.ts';
	import { ask } from './ask.ts';

	/** With no `matches` and no `problem`, it's still searching. */
	interface Asked {
		matches: Match[] | null;
		problem: string;
	}

	const asked = new SvelteMap<string, Asked>();

	let screen = '';
	$effect.root(() => {
		$effect(() => {
			const { pathname } = page.url;
			if (pathname === screen) return;
			screen = pathname;
			untrack(() => asked.clear());
		});
	});

	/** Undefined if these words haven't been sent. */
	export const askedOff = (words: string) => asked.get(words);

	/** Does nothing while these words are being searched, or once they've been answered. */
	export async function searchOff(words: string) {
		const before = asked.get(words);
		if (before && !before.problem) return;
		const searching: Asked = { matches: null, problem: '' };
		asked.set(words, searching);
		const answer = await ask('searchOff', { q: words });
		// The person has left the screen since.
		if (asked.get(words) !== searching) return;
		asked.set(
			words,
			answer.data
				? { matches: answer.data.matches as Match[], problem: '' }
				: { matches: null, problem: answer.problem }
		);
	}
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { FoodResult } from '#lib/server/foods/search.ts';
	import type { FoundFood } from '#lib/server/log/often.ts';
	import AddResult from './AddResult.svelte';
	import Button from './Button.svelte';
	import Card from './Card.svelte';
	import OffCredit from './OffCredit.svelte';

	interface Props {
		words: string;
		/** True when these words are about to be searched without a press. */
		coming: boolean;
		/** True when Macronaut has no match, so what's above says when nothing was found here either. */
		noneAbove: boolean;
		/** True when the results above have foods from Open Food Facts, which need its credit too. */
		credit: boolean;
		onpick: (food: FoundFood) => void;
	}

	let { words, coming, noneAbove, credit, onpick }: Props = $props();

	let answer = $derived(askedOff(words));
	let matches = $derived(answer?.matches ?? null);
	let searching = $derived(answer !== undefined && !answer.matches && !answer.problem);

	let opening = $state(false);
	let notOpened = $state('');

	/** Goes up once the words have changed, when a late answer is no use. */
	let turn = 0;
	$effect.pre(() => {
		void words;
		turn++;
		opening = false;
		notOpened = '';
	});
	onDestroy(() => turn++);

	async function pick({ barcode }: Match) {
		if (opening) return;
		const mine = turn;
		opening = true;
		notOpened = '';
		const reply = await ask('lookup', { barcode, source: 'off' });
		if (mine !== turn) return;
		opening = false;
		if (reply.data?.food) {
			const last = reply.data.amount as number | undefined;
			onpick({ ...(reply.data.food as FoodResult), last });
		} else notOpened = reply.problem ?? "Open Food Facts doesn't have that food any more.";
	}
</script>

<section aria-label="Open Food Facts">
	{#if matches === null}
		<Button
			variant="soft"
			size="large"
			disabled={searching || opening}
			onclick={() => searchOff(words)}
		>
			Search Open Food Facts
		</Button>
	{:else if matches.length > 0}
		<h2>From Open Food Facts</h2>
	{/if}
	<!-- Always here, because screen readers only announce changes to a region they know about. -->
	<p role="status">
		{opening
			? 'Opening it…'
			: searching || coming
				? 'Searching Open Food Facts…'
				: notOpened ||
					answer?.problem ||
					(matches?.length === 0 && !noneAbove
						? `Open Food Facts has nothing for "${words}".`
						: '')}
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
