<!-- A page with nothing to show: an icon, a title, what happened, and what to do. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';

	interface Props {
		icon: IconName;
		title: string;
		/** 2 when the page has its own title above it. */
		level?: 1 | 2;
		/** What happened. */
		children: Snippet;
		/** Large buttons, the main one first. */
		buttons?: Snippet;
	}

	let { icon, title, level = 1, children, buttons }: Props = $props();
</script>

<div class="empty">
	<Icon name={icon} size={44} />
	<svelte:element this={`h${level}`} class="title">{title}</svelte:element>
	<div class="what">{@render children()}</div>
	{#if buttons}<div class="buttons">{@render buttons()}</div>{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
		width: 100%;
		max-width: 24rem;
		margin: auto;
		padding: var(--space-10) var(--space-2);
		text-align: center;
	}

	.title {
		margin: 0;
		font-size: var(--text-heading);
		font-weight: 700;
		line-height: var(--line-height);
	}

	.what {
		color: var(--color-quiet);
		overflow-wrap: anywhere;
	}

	.buttons {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		width: 100%;
		margin-top: var(--space-2);
	}
</style>
