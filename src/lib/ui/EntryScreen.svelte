<!--
	The screen for one food in the log: its name, a way back to its day, and Save kept at the foot of a
	phone. The page has the form, whose ID is `form`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import { dayTitle } from './format.ts';
	import Icon from './Icon.svelte';
	import PageHeader from './PageHeader.svelte';

	interface Props {
		title: string;
		day: string;
		/** Said after the date, such as "Added by AI." */
		about?: string | null;
		form: string;
		disabled?: boolean;
		children: Snippet;
	}

	let { title, day, about, form, disabled, children }: Props = $props();
</script>

<div class="screen">
	<div class="bar">
		<PageHeader {title}>
			{#snippet back()}
				<Button variant="round" label="Back" href="/" query="?day={day}">
					<Icon name="left" size={22} />
				</Button>
			{/snippet}
		</PageHeader>
	</div>
	<div class="body">
		<p>{dayTitle(day, 'long')}.{about ? ` ${about}` : ''}</p>
		{@render children()}
	</div>
	<div class="foot">
		<Button type="submit" {form} {disabled} size="large">Save</Button>
	</div>
</div>

<style>
	/* The title has its own space above it, and the foot has the space for the home bar. */
	.screen {
		flex: 1;
		display: flex;
		flex-direction: column;
		width: 100%;
		margin: calc(-1 * var(--page-pad-top)) 0 calc(-1 * var(--page-pad-bottom));
	}

	.bar {
		display: grid;
		align-items: center;
		min-height: 3.5rem;
	}

	.body {
		padding-bottom: var(--space-5);
	}

	.body,
	.body :global(form) {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		min-width: 0;
	}

	p {
		margin: 0;
		color: var(--color-quiet);
	}

	/* A field that's scrolled to isn't left behind the foot. */
	.body :global(input) {
		scroll-margin-bottom: 8rem;
	}

	.foot {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: grid;
		margin: auto calc(-1 * var(--page-pad-right)) 0 calc(-1 * var(--page-pad-left));
		padding: var(--space-3) var(--page-pad-right)
			max(var(--space-3), calc(var(--safe-bottom) + var(--space-2))) var(--page-pad-left);
		border-top: 1px solid var(--color-line);
		background: var(--color-bg);
	}

	/* On the left of the fold, so that nothing crosses it. */
	:global(:root[data-layout='split']) .screen {
		max-width: calc(50vw - var(--safe-left) - var(--page-pad-left) - var(--page-pad-right));
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) .screen {
			max-width: 32rem;
			margin: 0;
		}

		:global(:where(:root:not([data-layout='split']))) .foot {
			position: static;
			margin: 0;
			padding: 0;
			border: 0;
			background: none;
		}
	}
</style>
