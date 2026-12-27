<script lang="ts">
	import '@fontsource-variable/dm-sans';
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Connection from '#lib/offline/Connection.svelte';
	import BottomBar from '#lib/ui/BottomBar.svelte';
	import { pagesWithoutBottomBar } from '#lib/ui/navigation.ts';
	import SideColumn from '#lib/ui/SideColumn.svelte';
	import Sidebar from '#lib/ui/Sidebar.svelte';
	import { watchViewportGap } from '#lib/ui/viewport-gap.ts';

	let { children } = $props();

	onMount(watchViewportGap);

	/** Shown by the error page when there's no connection, and that has no route. */
	const OFFLINE = ['/', '/add', '/foods', '/meals', '/scan', '/settings'];
	let current = $derived(
		page.error?.offline && OFFLINE.includes(page.url.pathname) ? page.url.pathname : page.route.id
	);
	// Nothing in the navigation works until someone has signed in.
	let signedOut = $derived(current?.startsWith('/(auth)/') ?? false);
</script>

<div class={['frame', { 'signed-in': !signedOut }]}>
	{#if !signedOut}
		<Sidebar {current} />
	{/if}
	<div class="column">
		<Connection />
		<main>
			{@render children()}
		</main>
		{#if !signedOut && !pagesWithoutBottomBar.some((id) => id === current)}
			<BottomBar {current} />
		{/if}
	</div>
	{#if !signedOut}
		<SideColumn {current} />
	{/if}
</div>

<style>
	.frame {
		display: flex;
		min-height: 100dvh;
	}

	.column {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
	}

	main {
		--page-pad-top: var(--space-3);
		--page-pad-left: var(--page-side);
		--page-pad-right: var(--page-side);
		--page-pad-bottom: calc(var(--space-7) + var(--safe-bottom));

		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--gap-sections);
		padding: var(--page-pad-top) var(--page-pad-right) var(--space-7) var(--page-pad-left);
	}

	/* The bottom bar leaves this room itself, but not when the side strip replaces it. */
	main:last-child,
	:global(:root[data-layout='split']) main {
		padding-bottom: var(--page-pad-bottom);
	}

	/* The side strip takes the right-hand safe area. There's none when it's on the left. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) .signed-in .column {
		padding-right: 0;
	}

	:global(:root[data-layout='column']) main {
		--page-pad-bottom: max(var(--space-10), calc(var(--safe-bottom) + var(--space-4)));

		gap: var(--space-4);
		padding-bottom: var(--page-pad-bottom);
	}

	:global(:root[data-layout='upright']) main {
		--page-pad-left: var(--space-7);
		--page-pad-right: var(--space-7);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) main {
			padding: 1.5rem 2rem 2rem;
		}

		:global(:where(:root:not([data-layout='split']))) main,
		:global(:where(:root:not([data-layout='split']))) main:last-child {
			padding-bottom: calc(2rem + var(--safe-bottom));
		}
	}
</style>
