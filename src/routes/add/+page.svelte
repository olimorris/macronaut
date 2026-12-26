<script lang="ts">
	import AddFood from '#lib/ui/AddFood.svelte';
	import Notice from '#lib/ui/Notice.svelte';
	import SplitDay from '#lib/ui/SplitDay.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();
</script>

<TimeZone known={data.timeZone} />

<SplitDay summary={data.summary} account={data.account} route="/add" meal={data.meal}>
	<AddFood
		account={data.account}
		day={data.day}
		today={data.today}
		meal={data.meal}
		often={data.often}
		picked={data.picked}
	/>
</SplitDay>

<Notice />
