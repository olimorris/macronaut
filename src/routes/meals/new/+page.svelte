<script lang="ts">
	import { resolve } from '$app/paths';
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import MealEditor from '../MealEditor.svelte';

	let { data, form } = $props();

	let query = $derived(`?day=${data.day}${data.meal ? `&meal=${data.meal}` : ''}`);
	let back = $derived(
		data.fromToday ? `${resolve('/')}?day=${data.day}` : `${resolve('/meals')}${query}`
	);
</script>

<svelte:head>
	<title>New meal - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<MealEditor
	title="New meal"
	items={data.items}
	action="?{query.slice(1)}{data.fromToday ? '&from=today' : ''}"
	{back}
	message={form?.message}
/>
