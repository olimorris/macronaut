<!-- A small label on a food, such as "Estimate" or "Added by Claude". -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';

	/** AI's tags have the `sparkle` icon. */
	let { icon, children }: { icon?: IconName; children: Snippet } = $props();
</script>

<span class="tag">
	{#if icon}<Icon name={icon} size={14} />{/if}
	{@render children()}
</span>

<style>
	.tag {
		vertical-align: middle;
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 0 var(--space-1-5);
		border: 1px solid var(--color-field);
		border-radius: var(--radius-tag);
		color: var(--color-text);
		font-size: var(--text-tiny);
		font-weight: 600;
	}
</style>
