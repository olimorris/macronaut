<script lang="ts">
	import { resolve } from '$app/paths';
	import Logo from './Logo.svelte';
	import type { NavLink } from './navigation';

	let { links, current }: { links: NavLink[]; current: string | null } = $props();
</script>

<nav class="sidebar wide-only" aria-label="Main">
	<div class="brand"><Logo /></div>
	<div class="links">
		{#each links.filter((link) => link.places.includes('sidebar')) as link (link.href)}
			<a href={resolve(link.href as '/')} aria-current={link.href === current ? 'page' : undefined}>
				{link.label}
			</a>
		{/each}
	</div>
</nav>

<style>
	.sidebar {
		position: sticky;
		top: 0;
		flex: none;
		width: calc(13rem + var(--safe-left));
		height: 100dvh;
		overflow-y: auto;
		padding: calc(var(--space-7) + var(--safe-top)) var(--space-5)
			calc(var(--space-7) + var(--safe-bottom)) calc(var(--space-5) + var(--safe-left));
		background: var(--color-soft);
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
	}

	.brand {
		padding: 0 var(--space-3);
	}

	.links {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		font-size: var(--text-base);
	}

	a {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border-radius: var(--radius-small);
		color: var(--color-quiet);
		text-decoration: none;
	}

	a:hover {
		color: var(--color-text);
	}

	a[aria-current='page'] {
		background: var(--color-tint);
		color: var(--color-accent);
		font-weight: 600;
	}
</style>
