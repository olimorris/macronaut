<!-- Shown in place of a page that can't be loaded: a saved day, or what needs a connection. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '#lib/ui/Button.svelte';
	import Day from '#lib/ui/Day.svelte';
	import DayHeader from '#lib/ui/DayHeader.svelte';
	import { dayTitle } from '#lib/ui/format.ts';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import { dayAfter, localDay } from './moment.ts';
	import { readDays, type SavedDays } from './store.ts';

	/** Undefined until the device has been asked. */
	let saved = $state.raw<SavedDays | null>();

	onMount(async () => {
		saved = await readDays().catch(() => null);
	});

	const NEEDS: [path: string, title: string, message: string][] = [
		['/add', 'Add food', 'Adding food needs a connection.'],
		['/today/entry/', 'Entry', 'Changing or removing an entry needs a connection.'],
		['/foods', 'Foods', 'Creating and changing foods needs a connection.'],
		['/meals', 'Saved meals', 'Saved meals need a connection.'],
		['/settings', 'Settings', 'Settings need a connection. So does signing out.'],
		['/', 'Offline', 'This page needs a connection.']
	];

	let [, title, message] = $derived(NEEDS.find(([path]) => page.url.pathname.startsWith(path))!);

	let today = $derived(page.url && localDay(new Date()));
	let day = $derived.by(() => {
		const asked = page.url.searchParams.get('day');
		return asked && dayAfter(asked, 0) ? asked : today;
	});
	let data = $derived(saved?.days.find((one) => one.day === day));
	let newest = $derived(saved?.days.at(-1)?.day);
</script>

<svelte:head>
	<title>{page.url.pathname === '/' ? 'Macronaut' : `${title} - Macronaut`}</title>
</svelte:head>

{#if page.url.pathname !== '/'}
	<PageHeader {title} />
	<p>{message}</p>
	<div><Button variant="outlined" href="/">Go to Today</Button></div>
{:else if data}
	<Day {data} saved endsToday={newest === today} />
{:else if saved !== undefined}
	<DayHeader {day} previous={dayAfter(day, -1)!} next={dayAfter(day, 1)!} />
	<p>
		{saved
			? "This day isn't saved on this device. You need a connection to see it."
			: 'No days are saved on this device. You need a connection to see them.'}
	</p>
	{#if newest}
		<p>
			<!-- Built with `resolve`, then given its query. -->
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
			<a href="{resolve('/')}?day={newest}">Go to {dayTitle(newest, 'long')}, the last one saved</a>
		</p>
	{/if}
{/if}

<style>
	p {
		margin: 0;
		color: var(--color-quiet);
		line-height: 1.4;
	}

	a {
		display: inline-block;
		padding: var(--space-3) 0;
	}
</style>
