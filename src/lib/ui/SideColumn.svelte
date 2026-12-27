<!--
	The navigation on a folding phone, closed or open on its side: icons in the strip that the clock and
	camera take from the screen. They sit at its foot, clear of both.
-->
<script lang="ts">
	import NavLinks from './NavLinks.svelte';

	let { current }: { current: string | null } = $props();
</script>

<div class="side-column">
	<nav aria-label="Main">
		<NavLinks place="column" {current} iconsOnly />
	</nav>
</div>

<style>
	.side-column {
		position: sticky;
		top: 0;
		display: none;
		flex: none;
		flex-direction: column;
		align-items: center;
		align-self: flex-start;
		justify-content: flex-end;
		width: var(--side-column);
		height: 100dvh;
		padding: var(--side-column-top) 0 max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
		border-left: 1px solid var(--color-line);
		background: var(--color-card);
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .side-column {
		display: flex;
	}

	nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	nav :global {
		a {
			position: relative;
			display: grid;
			place-items: center;
			width: 3.5rem;
			height: 3.5rem;
			border-radius: var(--radius-round);
			color: var(--color-text);
		}

		.icon {
			display: grid;
		}

		a[aria-current='page'] {
			background: var(--color-tint);
			color: var(--color-main);
		}

		a.prominent {
			background: var(--color-add);
			color: var(--color-onadd);
		}

		.prominent[aria-current='page'] {
			box-shadow:
				0 0 0 3px var(--color-card),
				0 0 0 6px var(--color-main);
		}

		a.off {
			color: var(--color-quiet);
		}

		/* Crosses out the icon, as there's no name to cross out. */
		.off .icon::after {
			content: '';
			position: absolute;
			top: calc(50% - 1px);
			left: calc(50% - 1rem);
			width: 2rem;
			height: 2px;
			background: currentColor;
			rotate: 45deg;
		}
	}
</style>
