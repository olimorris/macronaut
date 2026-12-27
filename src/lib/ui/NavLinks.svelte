<!--
	The links of one place in the navigation. Each place styles them itself, from `prominent` and `off`,
	`aria-current` and the `icon` around each icon.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import Icon from './Icon.svelte';
	import { linksIn, type Place } from './navigation.ts';

	interface Props {
		place: Place;
		/** The route of the page that's open. */
		current: string | null;
		/** Keeps the names for screen readers only. */
		iconsOnly?: boolean;
	}

	let { place, current, iconsOnly = false }: Props = $props();
</script>

{#each linksIn(place, { current, offline: connection.offline, page }) as link (link.href)}
	<!-- Built with `resolve`, then given its query. A link that's off has no address, so it can't open. -->
	<!-- eslint-disable svelte/no-navigation-without-resolve -->
	<a
		href={link.off ? undefined : resolve(link.href as '/') + link.query}
		class={{ prominent: link.prominent, scan: link.icon === 'scan', off: link.off }}
		role={link.off ? 'link' : undefined}
		aria-label={link.off ? `${link.label}, needs a connection` : undefined}
		aria-disabled={link.off ? 'true' : undefined}
		aria-current={link.current ? 'page' : undefined}
	>
		<span class="icon"><Icon name={link.icon} /></span>
		<span class={{ 'visually-hidden': iconsOnly }}>{link.label}</span>
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/each}
