<script lang="ts">
	import Day from '#lib/ui/Day.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<Day {data} account={data.account} order={data.order} />

<Notice day={data.day} account={data.account} />
