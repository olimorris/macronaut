<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageRouteId } from '$app/types';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';

	type Look =
		| {
				variant?: 'filled' | 'outlined';
				size?: 'regular' | 'large';
				label?: never;
				tinted?: never;
		  }
		| {
				/** An icon on its own, so `label` names it for screen readers. */
				variant: 'round';
				label: string;
				/** The accent tint of the mockups' add button. */
				tinted?: boolean;
				size?: never;
		  };

	type Props = Look &
		HTMLAttributes<HTMLElement> & {
			/** With an `href` it's a link, otherwise a button. */
			href?: PageRouteId;
			/** Put after a link's address, such as `?day=2026-12-26`. */
			query?: string;
			type?: HTMLButtonAttributes['type'];
			/** The ID of the form a button outside it sends. */
			form?: string;
			disabled?: boolean;
			children: Snippet;
		};

	let {
		variant = 'filled',
		size = 'regular',
		tinted = false,
		label,
		href,
		query = '',
		type = 'button',
		disabled,
		class: extra,
		children,
		...rest
	}: Props = $props();

	let classes = $derived(['button', variant, size, { tinted }, extra]);
</script>

{#if href !== undefined}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
	<a aria-label={label} {...rest} href={resolve(href as '/') + query} class={classes}>
		{@render children()}
	</a>
{:else}
	<button aria-label={label} {...rest} {type} {disabled} class={classes}>
		{@render children()}
	</button>
{/if}

<style>
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 0;
		border-radius: var(--radius-small);
		font-size: var(--text-base);
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
	}

	.button:disabled {
		cursor: default;
		opacity: 0.5;
	}

	.filled {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}

	.outlined {
		border: 1px solid var(--color-line);
		background: var(--color-bg);
		color: var(--color-text);
	}

	.large {
		min-height: 3.25rem;
		border-radius: var(--radius-large);
		font-size: var(--text-medium);
	}

	.filled.large {
		min-height: 3.5rem;
		font-size: var(--text-large);
	}

	.round {
		flex: none;
		width: var(--tap);
		height: var(--tap);
		padding: 0;
		border-radius: var(--radius-pill);
		background: var(--color-soft);
		color: var(--color-text);
	}

	.round.tinted {
		background: var(--color-tint);
		color: var(--color-accent);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .large,
		:global(:where(:root:not([data-layout='split']))) .filled.large {
			min-height: 3.25rem;
			padding: 0 var(--space-6);
			border-radius: var(--radius-medium);
			font-size: var(--text-medium);
		}
	}
</style>
