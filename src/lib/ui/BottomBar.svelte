<!-- The navigation on a phone, and on a folding phone held upright. -->
<script lang="ts">
	import { page } from '$app/state';
	import NavLinks from './NavLinks.svelte';

	let { current }: { current: string | null } = $props();

	// Without a connection that screen has no route, so the layout can't tell that it has its own foot.
	let hidden = $derived(page.error?.offline && page.url.pathname.startsWith('/today/waiting/'));
</script>

{#if !hidden}
	<nav class="bottom-bar phone-only" aria-label="Main">
		<NavLinks place="bottom-bar" {current} />
	</nav>
{/if}

<style>
	.bottom-bar {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: grid;
		grid-auto-columns: minmax(0, 1fr);
		grid-auto-flow: column;
		height: calc(var(--height-nav) + var(--safe-bottom));
		padding: var(--space-1-5) var(--space-2) var(--safe-bottom);
		border-top: 1px solid var(--color-line);
		background: var(--color-card);
	}

	/* The side strip takes its place. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) .bottom-bar {
		display: none;
	}

	.bottom-bar :global {
		a {
			position: relative;
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 3px;
			border-radius: var(--radius-input-small);
			color: var(--color-quiet);
			font-size: var(--text-tiny);
			font-weight: 600;
			text-align: center;
			text-decoration: none;
		}

		a .icon {
			display: grid;
		}

		.scan,
		.prominent {
			color: var(--color-text);
		}

		a[aria-current='page'] {
			color: var(--color-main);
			font-weight: 700;
		}

		.off {
			color: var(--color-quiet);
			text-decoration: line-through;
		}

		/* Its button stands above the bar, with a gap around it. */
		.prominent {
			justify-content: flex-end;
			padding-bottom: 5px;
		}

		.prominent .icon {
			position: absolute;
			top: -22px;
			place-items: center;
			width: 3.75rem;
			height: 3.75rem;
			border-radius: var(--radius-round);
			background: var(--color-add);
			box-shadow: 0 0 0 5px var(--color-card);
			color: var(--color-onadd);
		}
	}
</style>
