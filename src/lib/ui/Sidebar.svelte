<!-- The navigation on a desktop. -->
<script lang="ts">
	import Logo from './Logo.svelte';
	import NavLinks from './NavLinks.svelte';
	import Version from './Version.svelte';

	let { current }: { current: string | null } = $props();
</script>

<nav class="sidebar wide-only" aria-label="Main">
	<div class="brand"><Logo /></div>
	<NavLinks place="sidebar" {current} />
	<!-- Anyone can open the offline page, so it doesn't say which version this is. -->
	{#if current !== '/offline'}
		<div class="foot"><Version oneLine /></div>
	{/if}
</nav>

<style>
	.sidebar {
		position: sticky;
		top: 0;
		flex: none;
		width: calc(13.25rem + var(--safe-left));
		height: 100dvh;
		overflow-y: auto;
		padding: calc(1.5rem + var(--safe-top)) var(--space-3-5) calc(1.5rem + var(--safe-bottom))
			calc(var(--space-3-5) + var(--safe-left));
		border-right: 1px solid var(--color-line);
		background: var(--color-card);
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.brand {
		padding: 0 10px var(--space-5);
	}

	/* At the bottom, or after the links if the window is too short for that. */
	.foot {
		flex: none;
		margin-top: auto;
		padding: var(--space-3) var(--space-3) 0;
	}

	/* The navigation links only, which are the direct children. */
	.sidebar :global {
		> a {
			display: flex;
			flex: none;
			align-items: center;
			gap: var(--space-3);
			min-height: var(--tap);
			padding: 0 var(--space-3);
			border-radius: var(--radius-input);
			color: var(--color-quiet);
			font-weight: 500;
			text-decoration: none;
		}

		> a:hover {
			color: var(--color-text);
		}

		.icon {
			display: grid;
		}

		> a[aria-current='page'] {
			background: var(--color-tint);
			color: var(--color-main);
			font-weight: 700;
		}

		> a.prominent {
			justify-content: center;
			margin-bottom: var(--space-3-5);
			background: var(--color-add);
			color: var(--color-onadd);
			font-size: var(--text-button);
			font-weight: 700;
		}
	}
</style>
