<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		/** The quieter second line. */
		detail?: string;
		/** A value or button at the end of the row. */
		end?: Snippet;
	}

	let { title, detail, end }: Props = $props();
</script>

<div class="row">
	<div class="words">
		<span class="title">{title}</span>
		{#if detail}
			<span class="detail">{detail}</span>
		{/if}
	</div>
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
