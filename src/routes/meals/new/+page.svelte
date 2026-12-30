<script lang="ts">
	import TimeZone from '#lib/ui/TimeZone.svelte';
	import MealEditor from '../MealEditor.svelte';

	let { data, form } = $props();
</script>

<svelte:head>
	<title>New saved meal - Macronaut</title>
</svelte:head>

<TimeZone known={data.timeZone} />

<MealEditor
	foodUnit={data.foodUnit}
	title="New saved meal"
	items={data.items}
	action="?{data.keep.slice(1)}"
	back={data.back}
	message={form?.message}
/>
