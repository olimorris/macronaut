<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { navigating } from '$app/state';
	import { connection } from '#lib/offline/connection.svelte.ts';
	import { entriesOf } from '#lib/offline/send.svelte.ts';
	import AddFood from '#lib/ui/AddFood.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import SplitDay from '#lib/ui/SplitDay.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();

	let loadedAt = 0;
	// Set each time the server sends the page. Not a `$derived`, which waits until it's first read:
	// that can be after an entry was sent, which would then never be loaded.
	$effect.pre(() => {
		loadedAt = data && Date.now();
	});

	// The device forgets an entry a while after it's sent or removed. By then the day beside the list
	// has to have it from the server, or it would come and go there.
	$effect(() => {
		// Loading this page again would stop someone leaving it.
		if (connection.offline || navigating.to) return;
		const settled = entriesOf(data.account).some(({ settledAt }) => (settledAt ?? 0) > loadedAt);
		if (settled) void invalidateAll();
	});
</script>

<TimeZone known={data.timeZone} />

<SplitDay summary={data.summary} account={data.account} route="/add" meal={data.meal}>
	<AddFood
		account={data.account}
		day={data.day}
		today={data.today}
		foodUnit={data.summary.foodUnit}
		meal={data.meal}
		often={data.often}
		meals={data.meals}
		recipes={data.recipes}
		picked={data.picked}
	/>
</SplitDay>

<Notice day={data.day} account={data.account} savedMeals />
