<!-- Shown in place of a page that can't be loaded: what's saved here, or what needs a connection. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AddFood from '#lib/ui/AddFood.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Day from '#lib/ui/Day.svelte';
	import DayHeader from '#lib/ui/DayHeader.svelte';
	import EmptyPage from '#lib/ui/EmptyPage.svelte';
	import { dayTitle } from '#lib/ui/format.ts';
	import { notice } from '#lib/ui/log.svelte.ts';
	import { isMeal } from '#lib/ui/meals.ts';
	import Notice from '#lib/ui/Notice.svelte';
	import PageHeader from '#lib/ui/PageHeader.svelte';
	import RefusedElsewhere from '#lib/ui/RefusedElsewhere.svelte';
	import SavedMeals from '#lib/ui/SavedMeals.svelte';
	import type { Lists } from './format.ts';
	import { dayAfter, localDay } from './moment.ts';
	import { entriesOf, readWaiting } from './send.svelte.ts';
	import { readDays, readLists, type SavedDays } from './store.ts';
	import { emptyDay, showsSince } from './waiting.ts';
	import WaitingScreen from './WaitingScreen.svelte';

	/** Undefined until the device has been asked. */
	let saved = $state.raw<SavedDays | null>();
	let lists = $state.raw<Lists | null>(null);
	/** Who last signed in here. Null once they've signed out, and then there's no log to add to. */
	let account = $state<string | null>(null);

	onMount(async () => {
		// Entries can wait even if nothing else is saved.
		await readWaiting().catch(() => {});
		({ account, lists } = await readLists().catch(() => ({ account: null, lists: null })));
		saved = await readDays().catch(() => null);
	});

	/** Where foods that haven't been sent open. */
	const WAITING = '/today/waiting/';

	const NEEDS: [path: string, title: string, message: string][] = [
		['/add', 'Add food', 'Nobody is signed in here, so adding food needs a connection.'],
		['/today/entry/', 'Entry', 'Changing or removing an entry needs a connection.'],
		[WAITING, 'Entry', 'Changing or removing an entry needs a connection.'],
		['/scan', 'Scan a barcode', 'Scanning and looking up barcodes needs a connection.'],
		['/foods', 'Foods', 'Creating and changing foods needs a connection.'],
		['/meals', 'Saved meals', 'Creating and changing saved meals needs a connection.'],
		['/weight', 'Weight', 'Seeing, adding and correcting weights needs a connection.'],
		['/settings', 'Settings', 'Settings need a connection. So does signing out.'],
		['/', 'Offline', 'This page needs a connection.']
	];

	let path = $derived(page.url.pathname);
	let [, title, message] = $derived(NEEDS.find(([start]) => path.startsWith(start))!);

	let today = $derived(page.url && localDay(new Date()));
	let day = $derived.by(() => {
		const asked = page.url.searchParams.get('day');
		return asked && dayAfter(asked, 0) ? asked : today;
	});
	let meal = $derived.by(() => {
		const asked = page.url.searchParams.get('meal');
		return isMeal(asked) ? asked : null;
	});
	let data = $derived(saved?.days.find((one) => one.day === day));
	let newest = $derived(saved?.days.at(-1));
	/** A day saved by an older version of the app has none. */
	let foodUnit = $derived(newest?.foodUnit ?? 'g');
	let hasWaiting = $derived(
		entriesOf(account).some(
			(entry) => entry.day === day && showsSince(entry, saved?.updatedAt ?? 0)
		)
	);

	/** Its last food was just deleted. The day stays until the message with Undo goes. */
	let canPutBack = $derived(
		!!notice.added?.putBack && notice.added.day === day && notice.added.account === account
	);

	/**
	 * Loads the page again. Opened again, not reloaded: a reload could send a form a second time. A
	 * query that starts with a slash is the form's.
	 */
	function tryAgain() {
		const { pathname, search } = page.url;
		location.replace(pathname + (search.startsWith('?/') ? '' : search));
	}

	/** These work offline, once it's known whose log it is. */
	let adds = $derived(path === '/add' || path === '/meals');
</script>

<svelte:head>
	<title>{path === '/' ? 'Macronaut' : `${title} - Macronaut`}</title>
</svelte:head>

{#snippet tryAgainButton()}
	<Button size="large" onclick={tryAgain}>Try again</Button>
{/snippet}

{#if adds && saved === undefined}
	<PageHeader {title} />
{:else if adds && account}
	{#if path === '/add'}
		<AddFood
			{account}
			{day}
			{today}
			{foodUnit}
			{meal}
			often={lists?.often ?? null}
			meals={lists?.meals ?? null}
			saved
			savedAt={saved?.updatedAt ?? 0}
		/>
		<Notice {day} {account} />
	{:else}
		<SavedMeals {account} {day} {today} {meal} meals={lists?.meals ?? null} saved />
		<Notice />
	{/if}
{:else if path.startsWith(WAITING) && saved === undefined}
	<PageHeader {title} />
{:else if path.startsWith(WAITING) && account}
	{#key path}
		<WaitingScreen id={path.slice(WAITING.length)} {account} {today} {foodUnit} />
	{/key}
	<Notice />
{:else if path !== '/'}
	<EmptyPage icon="offline" {title}>
		{message}
		{#snippet buttons()}
			{@render tryAgainButton()}
			<Button variant="soft" size="large" href="/">Go to Today</Button>
		{/snippet}
	</EmptyPage>
{:else if data && account}
	<Day {data} {account} saved savedAt={saved!.updatedAt} endsToday={newest?.day === today} />
	<Notice {day} {account} />
{:else if saved !== undefined && account && (hasWaiting || canPutBack)}
	<Day
		data={emptyDay(day, today, newest)}
		{account}
		saved
		savedAt={saved?.updatedAt ?? 0}
		partial
		endsToday={newest ? newest.day === today : true}
	/>
	<Notice {day} {account} />
{:else if saved !== undefined}
	<DayHeader {day} {today} previous={dayAfter(day, -1)!} next={dayAfter(day, 1)!} />
	{#if account}
		<RefusedElsewhere {account} {day} />
	{/if}
	<EmptyPage icon="offline" title="Can't reach Macronaut" level={2}>
		{saved
			? "This day isn't saved on this device. You need a connection to see it."
			: 'No days are saved on this device. You need a connection to see them.'}
		{#if account}
			You can still add food to it.
		{/if}
		{#snippet buttons()}
			{@render tryAgainButton()}
			{#if account}
				<Button variant="soft" size="large" href="/add" query="?day={day}">Add food</Button>
			{/if}
			{#if newest}
				<Button variant="soft" size="large" href="/" query="?day={newest.day}">
					Go to {dayTitle(newest.day, 'long')}, the last one saved
				</Button>
			{/if}
		{/snippet}
	</EmptyPage>
{/if}
