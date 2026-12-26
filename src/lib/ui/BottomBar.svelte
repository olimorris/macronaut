<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { NavLink } from './navigation';

	let { links, current }: { links: NavLink[]; current: string | null } = $props();

	// From Today, "Add food" adds to the day on screen.
	const query = (href: string) => {
		if (href !== '/add' || current !== '/') return '';
		// Without a connection there's no data, so the day is only in the address.
		const day = page.data.day ?? (page.error && page.url.searchParams.get('day'));
		return day ? `?day=${day}` : '';
	};
</script>

<nav class="bottom-bar phone-only" aria-label="Main">
	{#each links.filter((link) => link.places.includes('bottom-bar')) as link (link.href)}
		<!-- Built with `resolve`, then given its query. -->
		<!-- eslint-disable svelte/no-navigation-without-resolve -->
		<a
			href={resolve(link.href as '/') + query(link.href)}
			class={{ prominent: link.prominent }}
			aria-current={link.href === current ? 'page' : undefined}
		>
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

	a {
		flex: 1;
		display: grid;
		place-items: center;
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
