<!--
	The search box and what it finds. Matches show as the person types. While the box is empty, it
	shows `children`.

	Open Food Facts is searched when its button or Enter is pressed. It's also searched by itself when
	Macronaut has no match and the words have stopped changing, but never while someone types, which it
	forbids.
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { FoundFood } from '#lib/server/log/often.ts';
	import AddResult from './AddResult.svelte';
	import Card from './Card.svelte';
	import { latestOnly } from './latest.ts';
	import { post } from './log.svelte.ts';
	import OffSearch, { askedOff, searchOff } from './OffSearch.svelte';
	import TextField from './TextField.svelte';
	import WarningBox from './WarningBox.svelte';

	interface Props {
		onpick: (food: FoundFood) => void;
		query?: string;
		/** Leaves out what can't go into a recipe. */
		ingredientsOnly?: boolean;
		/** Shown beside the box. */
		beside?: Snippet;
		/** What else to do when nothing matches. */
		advice?: string;
		/** Shown in place of the matches, such as the panel for a picked one. They're there again after. */
		instead?: Snippet;
		children?: Snippet;
	}

	let {
		onpick,
		query = $bindable(''),
		ingredientsOnly = false,
		beside,
		advice,
		instead,
		children
	}: Props = $props();

	let answer = $state<{ query: string; result: FoundFood[] | 'failed' } | null>(null);

	const search = latestOnly<FoundFood[]>(
		async (query, signal) => {
			const body = new FormData();
			body.append('q', query);
			if (ingredientsOnly) body.append('ingredients', 'yes');
			const reply = await post('search', body, signal);
			if (reply.type !== 'success') throw new Error('The search failed');
			return reply.data!.foods as FoundFood[];
		},
		(latest) => (answer = latest)
	);

	$effect(() => search(query));

	let words = $derived(query.trim());
	let off = $derived(askedOff(words));
	/** The words Enter was last pressed on, which show what it's doing before there are matches. */
	let entered = $state('');

	/** How long the words stay the same before Open Food Facts is searched by itself. */
	const STILL_AFTER = 1000;
	/** Shorter words are only searched with a press. */
	const SHORTEST = 3;

	let still = $state(false);
	/** Words typed without a connection are never searched by themselves. */
	let typedOffline = $state(false);
	$effect(() => {
		// Any change counts, a space too, as the person is still typing.
		void query;
		still = false;
		typedOffline = untrack(() => connection.offline);
		const timer = setTimeout(() => {
			still = true;
			typedOffline ||= connection.offline;
		}, STILL_AFTER);
		return () => clearTimeout(timer);
	});

	/** Macronaut's latest answer had no matches. For a moment it can be for earlier words. */
	let none = $derived(!!answer && answer.result !== 'failed' && answer.result.length === 0);
	/** True from Macronaut finding nothing until Open Food Facts is sent the words. */
	let coming = $derived(
		none && !off && words.length >= SHORTEST && !connection.offline && !typedOffline
	);
	$effect(() => {
		if (coming && still && answer?.query === query) untrack(() => searchOff(words));
	});

	/** Not while Open Food Facts may still have it, or when it couldn't say. */
	let saysNone = $derived(!coming && (!off || off.matches !== null));
	let nowhere = $derived(off?.matches?.length === 0 && answer?.query.trim() === words);

	function enter(event: KeyboardEvent) {
		// An Enter that only finishes a word on some keyboards isn't a search.
		// Safari ends the composition first, so only the key code, 229, tells of it there.
		if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
		event.preventDefault();
		// A held key repeats, which would send a failed search over and over.
		if (event.repeat || connection.offline || instead || !query.trim()) return;
		entered = words;
		searchOff(words);
	}
</script>

<div class="bar">
	<TextField
		variant="search"
		label="Search foods"
		placeholder="Search foods"
		autocomplete="off"
		enterkeyhint="search"
		onkeydown={enter}
		bind:value={query}
	/>
	{@render beside?.()}
</div>

{@render instead?.()}
{#if !query.trim()}
	{#if !instead}{@render children?.()}{/if}
{:else}
	<div class="found" hidden={instead !== undefined || (!answer && entered !== words)}>
		{#if answer}
			<div aria-label="Matching foods" role="region">
				{#if answer.result === 'failed'}
					<WarningBox role="alert" title="Search didn't work.">Check your connection.</WarningBox>
				{:else if answer.result.length === 0}
					<!-- Always here while there's no match, so that screen readers hear what appears in it. -->
					<div role="status">
						{#if saysNone}
							<div class="none">
								<h2>No foods {nowhere ? '' : 'in Macronaut '}match "{answer.query.trim()}"</h2>
								{#if (!off && !connection.offline) || advice}
									<p>
										{!off && !connection.offline
											? "Shops' and brands' foods are in Open Food Facts."
											: ''}
										{advice}
									</p>
								{/if}
							</div>
						{/if}
					</div>
				{:else}
					<Card as="ul" rows>
						{#each answer.result as food (`${food.source}-${food.id}`)}
							<AddResult {food} onclick={() => onpick(food)} />
						{/each}
					</Card>
				{/if}
			</div>
		{/if}
		<OffSearch
			{words}
			{coming}
			noneAbove={none}
			credit={!!answer &&
				answer.result !== 'failed' &&
				answer.result.some((food) => food.source === 'off')}
			{onpick}
		/>
	</div>
{/if}

<style>
	.bar {
		display: flex;
		gap: var(--space-2);
	}

	.found {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.found[hidden] {
		display: none;
	}

	.none {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		padding: 2.5rem 1.5rem;
		text-align: center;
		overflow-wrap: anywhere;
	}

	h2 {
		font-weight: 700;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}
</style>
