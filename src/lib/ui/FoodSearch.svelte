<!--
	The search box and what it finds. Matches show as the person types. While the box is empty, it
	shows `children`.

	Open Food Facts is only searched when its button or Enter is pressed, as it forbids searching while
	someone types.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import type { FoundFood } from '#lib/server/log/often.ts';
	import AddResult from './AddResult.svelte';
	import Card from './Card.svelte';
	import { latestOnly } from './latest.ts';
	import { post } from './log.svelte.ts';
	import OffSearch from './OffSearch.svelte';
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

	let off = $state<ReturnType<typeof OffSearch>>();
	/** The words Enter was last pressed on, which show what it's doing before there are matches. */
	let entered = $state('');
	/** Not once it has answered, and not without a connection. */
	let suggestOff = $derived(!connection.offline && !off?.answered());

	function enter(event: KeyboardEvent) {
		// An Enter that only finishes a word on some keyboards isn't a search.
		if (event.key !== 'Enter' || event.isComposing) return;
		event.preventDefault();
		if (connection.offline || instead || !query.trim()) return;
		entered = query.trim();
		off?.search();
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
	<div class="found" hidden={instead !== undefined || (!answer && entered !== query.trim())}>
		{#if answer}
			<div aria-label="Matching foods" role="region">
				{#if answer.result === 'failed'}
					<WarningBox role="alert" title="Search didn't work.">Check your connection.</WarningBox>
				{:else if answer.result.length === 0}
					<div class="none" role="status">
						<h2>No foods in Macronaut match "{answer.query.trim()}"</h2>
						{#if suggestOff || advice}
							<p>
								{suggestOff ? "Shops' and brands' foods are in Open Food Facts." : ''}
								{advice}
							</p>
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
		<!-- Keyed, so that other words start with nothing found and nothing asked. -->
		{#key query.trim()}
			<OffSearch
				bind:this={off}
				words={query.trim()}
				credit={!!answer &&
					answer.result !== 'failed' &&
					answer.result.some((food) => food.source === 'off')}
				{onpick}
			/>
		{/key}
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
