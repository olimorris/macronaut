<!--
	The navigation on a folding phone, closed or open on its side: icons in the strip that the clock and
	camera take from the screen. They sit at its foot, clear of both. The app icon goes between, where
	there's room for it.

	In the left half of an open one, it's the same strip on the left, in room of its own.
-->
<script lang="ts">
	import Logo from './Logo.svelte';
	import NavLinks from './NavLinks.svelte';

	let { current }: { current: string | null } = $props();
</script>

<div class="side-column">
	<div class="space">
		<Logo markOnly />
	</div>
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
		width: var(--side-column);
		height: 100dvh;
		padding: var(--side-column-top) 0 max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
		border-left: 1px solid var(--color-line);
		background: var(--color-card);
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .side-column {
		display: flex;
	}

	/* On the outer edge, with its line on the inner one. */
	:global(:root[data-side='left']) .side-column {
		order: -1;
		border-right: 1px solid var(--color-line);
		border-left: 0;
	}

	/* What the buttons leave over. The icon takes none of its own, so it can't move them. */
	.space {
		container-type: size;
		flex: 1;
		align-self: stretch;
		min-height: 0;
	}

	.space :global {
		.logo {
			justify-content: center;
			/*
			 * 240px from the top of the page, well below the clock. When a closed iPhone Duo's Dynamic
			 * Island is in use it pushes the clock and ring down to 229px, and a page can't tell.
			 */
			margin-top: calc(240px - var(--side-column-top));
		}

		svg {
			width: 3rem;
			height: 3rem;
		}
	}

	/* Hidden unless it fits with 8px below it. 58px is its margin above, 240px less the 182px top. */
	@container (height < calc(58px + 3rem + 8px)) {
		.space :global(.logo) {
			display: none;
		}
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
