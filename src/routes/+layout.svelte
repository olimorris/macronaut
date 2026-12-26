<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/500.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/space-grotesk/500.css';
	import '@fontsource/space-grotesk/600.css';
	import '@fontsource/space-grotesk/700.css';
	import '../app.css';
	import { page } from '$app/state';
	import Connection from '#lib/offline/Connection.svelte';
	import BottomBar from '#lib/ui/BottomBar.svelte';
	import { links, pagesWithoutBottomBar } from '#lib/ui/navigation.ts';
	import SideColumn from '#lib/ui/SideColumn.svelte';
	import Sidebar from '#lib/ui/Sidebar.svelte';

	let { children } = $props();

	/** Shown by the error page when there's no connection, and that has no route. */
	const OFFLINE = ['/', '/add', '/meals'];
	let current = $derived(
		page.error?.offline && OFFLINE.includes(page.url.pathname) ? page.url.pathname : page.route.id
	);
	// Nothing in the navigation works until someone has signed in.
	let signedOut = $derived(current?.startsWith('/(auth)/') ?? false);
</script>

<div class={['frame', { 'signed-in': !signedOut }]}>
	{#if !signedOut}
		<Sidebar {links} {current} />
	{/if}
	<div class="column">
		<Connection />
		<main>
			{@render children()}
		</main>
		{#if !signedOut && !pagesWithoutBottomBar.some((id) => id === current)}
			<BottomBar {links} {current} />
		{/if}
	</div>
	{#if !signedOut}
		<SideColumn {links} {current} />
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
		--page-pad-top: var(--space-7);
		--page-pad-left: var(--space-5);
		--page-pad-right: var(--space-5);
		--page-pad-bottom: calc(var(--space-7) + var(--safe-bottom));

		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--page-pad-top) var(--page-pad-right) var(--space-7) var(--page-pad-left);
	}

	/* The bottom bar leaves this room itself, but not when the navigation column replaces it. */
	main:last-child,
	:global(:root[data-layout='split']) main {
		padding-bottom: var(--page-pad-bottom);
	}

	/* The navigation column takes the right-hand safe area. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) .signed-in .column {
		padding-right: 0;
	}

	:global(:root[data-layout='column']) main {
		--page-pad-top: 0.875rem;
		--page-pad-left: var(--space-4);
		--page-pad-right: var(--space-4);
		--page-pad-bottom: max(var(--space-10), calc(var(--safe-bottom) + var(--space-4)));

		gap: var(--space-4);
		padding-bottom: var(--page-pad-bottom);
	}

	:global(:root[data-layout='upright']) main {
		--page-pad-left: var(--space-8);
		--page-pad-right: var(--space-8);

		gap: var(--space-6);
	}

	@media (min-width: 768px) {
		:global(:where(:root:not([data-layout='split']))) main {
			gap: var(--space-7);
			padding: var(--space-8) var(--space-10);
		}

		:global(:where(:root:not([data-layout='split']))) main,
		:global(:where(:root:not([data-layout='split']))) main:last-child {
			padding-bottom: calc(var(--space-10) + var(--safe-bottom));
		}
	}
</style>
