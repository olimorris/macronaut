<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		/** The quieter second line. */
		detail?: string;
		/** A value or button at the end of the row. */
		end?: Snippet;
		/** Makes the words a button. */
		onclick?: () => void;
	}

	let { title, detail, end, onclick }: Props = $props();
</script>

{#snippet words()}
	<span class="title">{title}</span>
	{#if detail}
		<span class="detail">{detail}</span>
	{/if}
{/snippet}

<div class="row">
	{#if onclick}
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
		padding: 14px 0;
		border-bottom: 1px solid var(--color-line);
	}

	.row:last-child {
		border-bottom: 0;
	}

	.words {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	button {
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--color-text);
		text-align: left;
	}

	.title {
		font-size: var(--text-large);
		font-weight: 600;
	}

	.detail {
		color: var(--color-quiet);
		font-size: var(--text-base);
		line-height: 1.4;
	}
</style>
