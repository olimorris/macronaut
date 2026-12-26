<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import BarcodeIcon from './BarcodeIcon.svelte';
	import { dayOnScreen } from './day-on-screen.ts';
	import { dayQuery, linksIn, type NavLink } from './navigation.ts';

	let { links, current }: { links: NavLink[]; current: string | null } = $props();

	// From Today, "Add food" and "Scan" add to the day on screen.
	const query = (link: NavLink) =>
		link.takesDay && current === '/' ? dayQuery(dayOnScreen(page)) : '';
</script>

<nav class="bottom-bar phone-only" aria-label="Main">
	{#each linksIn(links, 'bottom-bar', current, connection.offline) as link (link.href)}
		<!-- Built with `resolve`, then given its query. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={resolve(link.href as '/') + query(link)}
			class={{ prominent: link.prominent }}
			aria-current={link.href === current ? 'page' : undefined}
		>
			{#if link.icon === 'scan'}
				<BarcodeIcon />
			{/if}
			{link.label}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
</nav>

<style>
	.bottom-bar {
		position: sticky;
		bottom: 0;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-5)
			max(var(--space-7), calc(var(--safe-bottom) + var(--space-2)));
		border-top: 1px solid var(--color-line);
		background: var(--color-bg);
		font-size: var(--text-base);
	}

	/* The navigation column takes its place. */
	:global(:root:is([data-layout='column'], [data-layout='split'])) .bottom-bar {
		display: none;
	}

	a {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: 3.25rem;
		color: var(--color-quiet);
		text-decoration: none;
	}

	a:hover {
		color: var(--color-text);
	}

	a[aria-current='page'] {
		color: var(--color-accent);
		font-weight: 600;
	}

	a.prominent {
		flex: 1.5;
		border-radius: var(--radius-pill);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-size: var(--text-large);
		font-weight: 600;
	}
</style>
