<!--
	The layout of these pages and the one that approves an app: a title with a way back, one column, and
	on a phone the main buttons kept in view at the foot.
-->
<script lang="ts">
	import type { PageRouteId } from '$app/types';
	import type { Snippet } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';

	interface Props {
		/** The page writes its own when it's left out. */
		title?: string;
		back?: { href: PageRouteId; label: string };
		children: Snippet;
		/** One button, or two side by side. */
		foot?: Snippet;
	}

	let { title, back, children, foot }: Props = $props();
</script>

<div class={['screen', { 'with-foot': foot }]}>
	{#if title}
		<div class="bar">
			<PageHeader {title}>
				{#snippet back()}
					{@render backButton()}
				{/snippet}
			</PageHeader>
		</div>
	{/if}
	<div class="body">
		{@render children()}
	</div>
	{#if foot}
		<div class="foot">{@render foot()}</div>
	{/if}
</div>

{#snippet backButton()}
	{#if back}
		<Button variant="round" href={back.href} label={back.label}>
			<Icon name="left" size={22} />
		</Button>
	{/if}
{/snippet}

<style>
	/* The title has its own space above it, so the page's isn't needed. */
	.screen {
		flex: 1;
		display: flex;
		flex-direction: column;
		width: 100%;
		margin-top: calc(-1 * var(--page-pad-top));
	}

	.bar {
		display: grid;
		align-items: center;
		min-height: 3.5rem;
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		min-width: 0;
	}

	.body:first-child {
		padding-top: var(--space-4);
	}

	.body :global {
		p {
			margin: 0;
			overflow-wrap: anywhere;
		}

		.quiet {
			color: var(--color-quiet);
		}

		.small {
			font-size: var(--text-second);
		}

		section {
			display: flex;
			flex-direction: column;
			gap: var(--gap-cards);
			min-width: 0;
		}

		h2 {
			overflow-wrap: anywhere;
		}
	}

	/* The foot has the space for the home bar itself. */
	.with-foot {
		margin-bottom: calc(-1 * var(--page-pad-bottom));
	}

	/* A field that's scrolled to isn't left behind the foot, and nor is what's wrong with it. */
	.with-foot :global(:is(input, .field)) {
		scroll-margin-bottom: 8rem;
	}

	.with-foot .body {
		padding-bottom: var(--space-5);
	}

	.foot {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		gap: var(--space-2);
		margin: auto calc(-1 * var(--page-pad-right)) 0 calc(-1 * var(--page-pad-left));
		padding: var(--space-3) var(--page-pad-right)
			max(var(--space-3), calc(var(--safe-bottom) + var(--space-2))) var(--page-pad-left);
		border-top: 1px solid var(--color-line);
		background: var(--color-bg);
	}

	/* On the left of the fold. A panel opens on the right of it. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--safe-left) - var(--page-pad-left) - var(--page-pad-right));
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) {
			.screen {
				max-width: 32rem;
				margin: 0;
			}

			.bar {
				min-height: 3.25rem;
				margin-bottom: var(--space-4);
			}

			.body:first-child,
			.with-foot .body {
				padding-block: 0;
			}

			.foot {
				position: static;
				margin: var(--gap-sections) 0 0;
				padding: 0;
				border: 0;
				background: none;
			}
		}
	}
</style>
