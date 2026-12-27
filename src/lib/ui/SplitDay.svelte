<!--
	A folding phone opened on its side: the day on the left, and the screen on the right. Any other
	time only the screen shows. It's the same elements either way, so folding loses nothing typed.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import { withWaiting } from '#lib/offline/waiting.ts';
	import type { DayData } from '#lib/server/offline/days.ts';
	import DaySummary from './DaySummary.svelte';
	import type { Meal } from './meals.ts';

	interface Props {
		/** The day being added to, as the server sent it. */
		summary: DayData;
		account: string;
		/** The screen the days either side stay on. */
		route: '/add' | '/scan';
		meal: Meal | null;
		children: Snippet;
	}

	let { summary, account, route, meal, children }: Props = $props();

	// Worked out again each time the server sends the day.
	let loadedAt = $derived.by(() => summary && Date.now());
	let data = $derived(withWaiting(summary, entriesOf(account), loadedAt));

	const href = (day: string) => `${resolve(route)}?day=${day}${meal ? `&meal=${meal}` : ''}`;
</script>

<div class="split">
	<div class="split-day">
		<DaySummary {data} {href} />
	</div>
	<div class="split-main">
		{@render children()}
	</div>
</div>

<style>
	/* The summary has its own padding and background, and scrolls by itself. */
	:global(:root[data-layout='split']) .split-day {
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		padding: 0;
		overflow: visible;
	}

	/* Add food explains the + under its saved meals. The day explains it for both when it has one. */
	:global(:root[data-layout='split'])
		.split:has(.split-day :global([data-explains-plus]))
		.split-main
		:global(.card + .small) {
		display: none;
	}
</style>
