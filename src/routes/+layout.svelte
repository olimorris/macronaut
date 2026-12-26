<script lang="ts">
	import '@fontsource/inter/400.css';
	import '@fontsource/inter/500.css';
	import '@fontsource/inter/600.css';
	import '@fontsource/space-grotesk/500.css';
	import '@fontsource/space-grotesk/600.css';
	import '@fontsource/space-grotesk/700.css';
	import '../app.css';
	import { page } from '$app/state';
	import BottomBar from '#lib/ui/BottomBar.svelte';
	import { links, pagesWithoutBottomBar } from '#lib/ui/navigation.ts';
	import Sidebar from '#lib/ui/Sidebar.svelte';

	let { children } = $props();

	let current = $derived(page.route.id);
	// Nothing in the navigation works until someone has signed in.
	let signedOut = $derived(current?.startsWith('/(auth)/') ?? false);
</script>

<div class="frame">
	{#if !signedOut}
		<Sidebar {links} {current} />
	{/if}
	<div class="column">
		<main>
			{@render children()}
		</main>
		{#if !signedOut && !pagesWithoutBottomBar.some((id) => id === current)}
			<BottomBar {links} {current} />
		{/if}
	</div>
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
	}

	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--space-7) var(--space-5);
	}

	@media (min-width: 768px) {
		main {
			gap: var(--space-7);
			padding: var(--space-8) var(--space-10) var(--space-10);
		}
	}
</style>
