<!--
	Says when there's no connection, and puts things right once it's back. Sends what's waiting on this
	device, and saves what can be added without a connection. In every page.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { canReachServer, connection, lostConnection } from './connection.svelte.ts';
	import { updateLists } from './lists.ts';
	import { momentText } from './moment.ts';
	import { sendWaiting, watchWaiting } from './send.svelte.ts';

	/** How often to try the server, in milliseconds. */
	const EVERY = 5000;

	let tryNow = () => {};

	$effect(() => {
		if (page.error?.offline) lostConnection();
	});

	$effect(() => {
		if (!connection.offline) return;
		let stopped = false;
		(async () => {
			while (!stopped) {
				if (document.visibilityState === 'visible' && (await canReachServer())) {
					if (!stopped) backOnline();
					return;
				}
				await new Promise<void>((done) => {
					const timer = setTimeout(done, EVERY);
					tryNow = () => {
						clearTimeout(timer);
						done();
					};
				});
			}
		})();
		return () => {
			stopped = true;
			tryNow();
		};
	});

	/** An offline page whose server is back. */
	let canReopen = $state(false);

	$effect(() => {
		if (canReopen && page.error?.offline && !connection.busy) {
			// Opened again, not reloaded: a reload could send a form a second time. A query that starts
			// with a slash is the form's.
			const { pathname, search } = page.url;
			location.replace(pathname + (search.startsWith('?/') ? '' : search));
		}
	});

	function backOnline() {
		connection.offline = false;
		canReopen = true;
		void sendWaiting();
		// Other pages may have something typed in them.
		if (page.route.id === '/') invalidateAll();
	}

	// A page that opened shows that the server is back.
	afterNavigate(() => {
		canReopen = false;
		if (page.error) return;
		tryNow();
		void sendWaiting();
	});

	/** The pages that load the same lists, or follow a change to them. */
	const LISTS = ['/', '/add', '/foods'];
	let hasLists = false;

	// Again each time a page's data changes, and once wherever the app is opened.
	$effect(() => {
		const { id } = page.route;
		if (!page.data || page.error || !id || id.startsWith('/(auth)')) return;
		if (hasLists && !LISTS.includes(id)) return;
		hasLists = true;
		void updateLists();
	});

	function inFront() {
		tryNow();
		if (document.visibilityState === 'visible' && !connection.offline) void sendWaiting();
	}

	onMount(watchWaiting);

	onMount(() => {
		if (!navigator.onLine) lostConnection();

		const worker = navigator.serviceWorker;
		if (!worker) return;
		// The first page is opened before the service worker, so it hasn't saved any days.
		const [opened] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		// A redirect looks like signing out to the service worker, so it has removed the ones it had.
		if (opened?.workerStart && opened.redirectCount === 0) return;
		const update = () => worker.controller?.postMessage('update');
		update();
		worker.addEventListener('controllerchange', update);
		return () => worker.removeEventListener('controllerchange', update);
	});
</script>

<svelte:window onoffline={lostConnection} ononline={inFront} />
<svelte:document onvisibilitychange={inFront} />

<!-- Always here, because screen readers only announce changes to a region they know about. -->
<div role="status">
	{#if connection.offline}
		<p>
			You're offline.
			{#if connection.updatedAt}
				Days last updated {momentText(new Date(connection.updatedAt), new Date())}.
			{/if}
		</p>
	{/if}
</div>

<style>
	p {
		margin: 0;
		padding: var(--space-2) var(--space-5);
		background: var(--color-soft);
		color: var(--color-quiet);
		font-size: var(--text-small);
		line-height: 1.4;
		text-align: center;
	}
</style>
