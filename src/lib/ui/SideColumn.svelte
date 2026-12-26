<!--
	The navigation on a folding phone, closed or open on its side: a column of icons in the strip
	that the clock and camera take from the screen. The icons sit at its foot, clear of both.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import BarcodeIcon from './BarcodeIcon.svelte';
	import { dayOnScreen } from './day-on-screen.ts';
	import { dayQuery, linksIn, type NavLink } from './navigation.ts';

	let { links, current }: { links: NavLink[]; current: string | null } = $props();

	/** The screens that show a day, which "Add food" and "Scan" add to. */
	const DAY_SCREENS = ['/', '/add', '/scan'];

	const query = (link: NavLink) =>
		link.takesDay && DAY_SCREENS.some((id) => id === current) ? dayQuery(dayOnScreen(page)) : '';
</script>

<div class="side-column">
	<nav aria-label="Main">
		{#each linksIn(links, 'column', current, connection.offline) as link (link.href)}
			<!-- Built with `resolve`, then given its query. -->
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={resolve(link.href as '/') + query(link)}
				class={{ prominent: link.prominent }}
				aria-label={link.label}
				aria-current={link.href === current ? 'page' : undefined}
			>
				{#if link.icon === 'scan'}
					<BarcodeIcon />
				{:else}
					<svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
						{#if link.icon === 'today'}
							<path
								d="M9.2 21.6A9.5 9.5 0 1 1 16.8 21.6"
								stroke="currentColor"
								stroke-width="2.2"
							/>
							<circle cx="13" cy="22" r="2.6" fill="currentColor" />
						{:else}
							<path
								d="M13 5v16M5 13h16"
								stroke="currentColor"
								stroke-width="2.6"
								stroke-linecap="round"
							/>
						{/if}
					</svg>
				{/if}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{/each}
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
		padding-bottom: max(2.625rem, calc(var(--safe-bottom) + var(--space-2)));
	}

	:global(:root:is([data-layout='column'], [data-layout='split'])) .side-column {
		display: flex;
	}

	nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	a {
		display: grid;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: var(--radius-pill);
		color: var(--color-quiet);
	}

	a :global(svg) {
		width: 26px;
		height: 26px;
	}

	a[aria-current='page'] {
		background: var(--color-tint);
		color: var(--color-accent);
	}

	a.prominent {
		background: var(--color-accent);
		color: var(--color-on-accent);
	}
</style>
