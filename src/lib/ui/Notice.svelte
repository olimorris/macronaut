<!-- Says what was just added or moved, with a way to undo it, or why it couldn't be. -->
<script lang="ts">
	import { connection } from '#lib/offline/connection.svelte.ts';
	import CloseIcon from './CloseIcon.svelte';
	import { notice, undoLastAdd } from './log.svelte.ts';

	/** The day on screen, to offer the undo of an add to it. Without one, only problems show. */
	let { day, account }: { day?: string; account?: string } = $props();

	let added = $derived.by(() => {
		const { added } = notice;
		if (added?.day !== day) return null;
		// Not every page says whose log it adds to.
		return added?.account === undefined || added.account === account ? added : null;
	});
	let canUndo = $derived(added && (added.kept || !connection.offline));
	let undoing = $state(false);

	async function undo() {
		undoing = true;
		await undoLastAdd();
		undoing = false;
	}

	function dismiss() {
		notice.added = null;
		notice.problem = null;
	}
</script>

<!-- Always here, because screen readers only announce changes to a region they know about. -->
<div class="place" role="status">
	{#if added || notice.problem}
		<div class="notice">
			<span>
				{notice.problem ?? added?.text}
				{#if added && !canUndo}
					Undo needs a connection.
				{/if}
			</span>
			{#if canUndo}
				<button type="button" class="undo" disabled={undoing} onclick={undo}>Undo</button>
			{/if}
			<button type="button" class="dismiss" aria-label="Dismiss" onclick={dismiss}>
				<CloseIcon />
			</button>
		</div>
	{/if}
</div>

<style>
	.place {
		position: fixed;
		right: var(--space-5);
		bottom: calc(6.5rem + var(--safe-bottom));
		left: var(--space-5);
		z-index: 1;
	}

	/* Clear of the navigation column, which has no bar below it. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) .place {
		right: calc(var(--side-column) + var(--space-3));
		bottom: calc(var(--space-7) + var(--safe-bottom));
		left: calc(var(--space-4) + var(--safe-left));
	}

	/* Over the right side, so that the day stays in view. */
	:global(:root[data-layout='split']) .place {
		left: calc(50vw + var(--space-4));
	}

	/* Out of the way of a food being dragged, which may have a meal under here to drop it on. */
	:global(:root:has([data-carrying])) .place {
		visibility: hidden;
	}

	.notice {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
		border-radius: var(--radius-large);
		background: var(--color-text);
		color: var(--color-bg);
		font-size: var(--text-base);
	}

	span {
		flex: 1;
		min-width: 0;
		padding: var(--space-2) 0;
	}

	button {
		min-width: var(--tap);
		min-height: var(--tap);
		border: 0;
		border-radius: var(--radius-small);
		background: transparent;
		color: inherit;
	}

	.undo {
		font-weight: 600;
		text-decoration: underline;
	}

	.dismiss {
		display: grid;
		place-items: center;
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .place {
			right: var(--space-10);
			bottom: var(--space-7);
			left: auto;
			width: 24rem;
		}
	}
</style>
