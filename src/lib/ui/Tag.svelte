<!-- A small label on a food, such as "Estimate". -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<span class="tag">
	{@render children()}
</span>

<style>
	.tag {
		vertical-align: middle;
		display: inline-flex;
		align-items: center;
		padding: 0 var(--space-1-5);
		border: 1px solid var(--color-field);
		border-radius: var(--radius-tag);
		color: var(--color-text);
		font-size: var(--text-tiny);
		font-weight: 600;
	}
</style>
