<!-- What's been added since the scan screen was opened, each with a way to undo it. -->
<script module lang="ts">
	import type { Meal } from '#lib/ui/meals.ts';

	export interface Added {
		/** The log entry's. */
		id: string;
		name: string;
		/** With its unit, such as "200 g". */
		amount: string;
		meal: Meal;
		undoing: boolean;
		/** Why it couldn't be undone. */
		problem: string;
	}
</script>

<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import { MEAL_LABELS } from '#lib/ui/meals.ts';

	let { added, onundo }: { added: Added[]; onundo: (item: Added) => void } = $props();
</script>

{#if added.length > 0}
	<section aria-labelledby="added">
		<h2 id="added">Added</h2>
		<ul>
			{#each added as item (item.id)}
				<li>
					<div class="what">
						<span class="name">{item.name}</span>
						<span class="detail">{item.amount}, {MEAL_LABELS[item.meal].toLowerCase()}</span>
						{#if item.problem}
							<span class="problem" role="alert">{item.problem}</span>
						{/if}
					</div>
					<Button
						variant="outlined"
						aria-label="Undo {item.name}"
						disabled={item.undoing}
						onclick={() => onundo(item)}
					>
						Undo
					</Button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	h2 {
		color: var(--color-quiet);
		font-size: var(--text-base);
		font-weight: 600;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--color-line);
	}

	.what {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.name {
		font-size: var(--text-medium);
		font-weight: 600;
	}

	.detail,
	.problem {
		color: var(--color-quiet);
		font-size: var(--text-base);
	}

	.problem {
		color: var(--color-text);
		font-weight: 600;
	}
</style>
