<!-- Says when entries on days other than the one shown couldn't be saved, with links to them. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { dayTitle } from './format.ts';

	let { account, day }: { account: string; day: string } = $props();

	let days = $derived.by(() => {
		const refused = entriesOf(account).filter(
			(entry) => entry.state === 'refused' && entry.day !== day
		);
		return [...Map.groupBy(refused, (entry) => entry.day)].sort(([a], [b]) => (a < b ? -1 : 1));
	});
</script>

{#if days.length > 0}
	<ul>
		{#each days as [other, { length }] (other)}
			<li>
				<!-- Built with `resolve`, then given its query. -->
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
				<a href="{resolve('/')}?day={other}">
					{length === 1 ? "1 entry couldn't be saved" : `${length} entries couldn't be saved`} on {dayTitle(
						other,
						'long'
					)}
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		margin: 0;
		padding: var(--space-1) var(--space-4);
		border-radius: var(--radius-tile);
		background: var(--color-warn);
		list-style: none;
	}

	a {
		display: flex;
		align-items: center;
		min-height: var(--tap);
		color: var(--color-text);
		font-size: var(--text-label);
		font-weight: 600;
	}
</style>
