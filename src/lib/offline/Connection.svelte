<!-- Says when there's no connection, and puts things right once it's back. In every page. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { canReachServer, connection, lostConnection } from './connection.svelte.ts';
	import { momentText } from './moment.ts';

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

	function backOnline() {
		if (page.error?.offline) {
			// Opened again, not reloaded: a reload could send a form a second time. A query that starts
			// with a slash is the form's.
			const { pathname, search } = page.url;
			location.replace(pathname + (search.startsWith('?/') ? '' : search));
			return;
		}
		connection.offline = false;
		// Other pages may have something typed in them.
		if (page.route.id === '/') invalidateAll();
	}

	// A page that opened shows that the server is back.
	afterNavigate(() => {
		if (!page.error) tryNow();
	});

	onMount(() => {
		if (!navigator.onLine) lostConnection();

		const worker = navigator.serviceWorker;
		if (!worker) return;
		// The first page is opened before the service worker, so it hasn't saved any days.
		const [opened] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
		if (opened?.workerStart) return;
		const update = () => worker.controller?.postMessage('update');
		update();
		worker.addEventListener('controllerchange', update);
		return () => worker.removeEventListener('controllerchange', update);
	});
</script>

<svelte:window onoffline={lostConnection} ononline={() => tryNow()} />
<svelte:document onvisibilitychange={() => tryNow()} />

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
