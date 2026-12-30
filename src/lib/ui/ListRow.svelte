<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageRouteId } from '$app/types';
	import type { Snippet } from 'svelte';
	import ChevronIcon from './ChevronIcon.svelte';
	import { orMore } from './MacroBar.svelte';

	interface Props {
		title: string;
		/** The quieter second line. In two parts, it has a + between them, read out as "or more". */
		detail?: string | [before: string, after: string];
		/** More quiet lines under the title, each on its own. */
		lines?: string[];
		/** A value or button at the end of the row. */
		end?: Snippet;
		/** Makes the words a button. */
		onclick?: () => void;
		/** Makes the row a link, with a chevron at its end. An outside address opens in a new tab. */
		href?: PageRouteId | `https://${string}`;
		/** Put after the link's address, such as `?day=2026-12-26`. */
		query?: string;
	}

	let { title, detail, lines = [], end, onclick, href, query = '' }: Props = $props();

	let outside = $derived(href?.startsWith('https://'));
</script>

{#snippet words()}
	<span class="lines">
		<span class="title">{title}</span>
		{#if detail}
			<span class="detail">
				{#if typeof detail === 'string'}
					{detail}
				{:else}
					{detail[0]}{@render orMore()}{detail[1]}
				{/if}
			</span>
		{/if}
		{#each lines as line, i (i)}
			<span class="detail">{line}</span>
		{/each}
	</span>
{/snippet}

<div class="row">
	{#if href !== undefined}
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			class="words"
			href={outside ? href : resolve(href as '/') + query}
			target={outside ? '_blank' : undefined}
			rel={outside ? 'noreferrer' : undefined}
		>
			{@render words()}
			<ChevronIcon direction="right" />
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{:else if onclick}
		<button type="button" class="words" {onclick}>{@render words()}</button>
	{:else}
		<div class="words">{@render words()}</div>
	{/if}
	{@render end?.()}
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--height-row);
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--color-line);
	}

	.row:last-child {
		border-bottom: 0;
	}

	.words {
		flex: 1;
		align-self: stretch;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
		min-height: var(--tap);
	}

	.lines {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}

	a,
	button {
		padding: 0;
		border: 0;
		border-radius: var(--radius-input-small);
		background: transparent;
		color: var(--color-text);
		text-align: left;
		text-decoration: none;
	}

	a > :global(svg) {
		color: var(--color-quiet);
	}

	.title {
		font-size: var(--text-body);
		font-weight: 600;
	}

	.detail {
		/* Holds what's only for screen readers, which would make the page itself scroll. */
		position: relative;
		color: var(--color-quiet);
		font-size: var(--text-second);
	}
</style>
