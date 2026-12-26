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
	import DayHeader from './DayHeader.svelte';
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
		<DayHeader day={data.day} previous={data.previous} next={data.next} {href} />
		<DaySummary {data} />
	</div>
	<div class="split-main">
		{@render children()}
	</div>
</div>
