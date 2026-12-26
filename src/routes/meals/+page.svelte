<script lang="ts">
	import Notice from '#lib/ui/Notice.svelte';
	import SavedMeals from '#lib/ui/SavedMeals.svelte';
	import TimeZone from '#lib/ui/TimeZone.svelte';

	let { data } = $props();
</script>

<TimeZone known={data.timeZone} />

<SavedMeals
	account={data.account}
	day={data.day}
	today={data.today}
	meal={data.meal}
	meals={data.meals}
/>

<Notice />
