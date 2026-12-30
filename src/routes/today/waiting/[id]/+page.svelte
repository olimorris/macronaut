<!-- A food that's waiting on this device. Without a connection, `OfflinePage` shows the same screen. -->
<script lang="ts">
	import { page } from '$app/state';
	import WaitingScreen from '#lib/offline/WaitingScreen.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();
</script>

<TimeZone known={data.timeZone} />

{#key page.params.id}
	<WaitingScreen
		id={page.params.id!}
		account={data.account}
		today={data.today}
		foodUnit={data.foodUnit}
	/>
{/key}

<Notice />
